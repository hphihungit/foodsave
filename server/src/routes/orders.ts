import { Router } from 'express';
import { Order, Bag, Store, Voucher, Review, Report, Message, User, Donation, Types } from '../models';
import { ah, requireAuth, requireRole, HttpError, AuthRequest } from '../middleware/auth';
import { addPoints, notify, orderItems, orderKg, randomCode, refreshRating, vnClock, vnDay, CO2_PER_KG } from '../utils';

const r = Router();
r.use(requireAuth);

const populateOrder = (q: any) =>
  q
    .populate('store', 'name address location phone logo cover rating')
    .populate('bag', 'title image price originalPrice pickupStart pickupEnd weightKg category')
    .populate('buyer', 'name phone avatar')
    .populate('voucher', 'code title');

/** Up to 4 uploaded image paths ("/uploads/…") from a request body. */
const imagesOf = (v: unknown) =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && x.startsWith('/uploads/')).slice(0, 4);

/** Loads an order the caller is allowed to see (its buyer or the owning store). */
async function loadOrder(req: AuthRequest, id: string) {
  if (!Types.ObjectId.isValid(id)) throw new HttpError(404, 'Không tìm thấy đơn hàng');
  const order: any = await populateOrder(Order.findById(id));
  if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
  const isBuyer = String(order.buyer?._id) === req.userId;
  let isStore = false;
  if (req.role === 'store') isStore = !!(await Store.exists({ _id: order.store?._id, owner: req.userId }));
  if (!isBuyer && !isStore) throw new HttpError(403, 'Không có quyền xem đơn hàng này');
  return { order, isBuyer, isStore };
}

/**
 * Moves an order to a new status only if it is still in one of `from`, in a single atomic update.
 * Points, money and stock must be changed only after this succeeds, so parallel requests can't apply them twice.
 */
async function transition(id: any, from: string[], set: Record<string, unknown>) {
  const filter: any = { _id: id, status: { $in: from } };
  const order: any = await populateOrder(Order.findOneAndUpdate(filter, { $set: set }, { new: true }));
  if (!order) throw new HttpError(409, 'Đơn hàng vừa thay đổi trạng thái, vui lòng tải lại');
  return order;
}

/** Puts bags back in stock. Only a sold-out bag goes back on sale; one the store paused stays paused. */
async function restock(bagId: any, qty: number) {
  await Bag.updateOne({ _id: bagId }, { $inc: { quantity: qty } });
  await Bag.updateOne({ _id: bagId, status: 'soldout', quantity: { $gt: 0 } }, { status: 'active' });
}

// ---------- Vouchers (B-30, B-31) ----------
const hasOrdered = async (userId: string) => !!(await Order.exists({ buyer: userId, status: { $ne: 'cancelled' } }));

/** The buyer's saved vouchers, used ones included (B-30 "Đã dùng" tab). */
r.get(
  '/vouchers',
  ah(async (req, res) => {
    const [vouchers, ordered] = await Promise.all([Voucher.find({ owner: req.userId }).sort({ used: 1, expiresAt: 1 }).lean(), hasOrdered(String(req.userId))]);
    // `blocked`: a condition the app can't check by itself.
    res.json(vouchers.map((v) => ({ ...v, blocked: v.firstOrderOnly && ordered ? 'Chỉ đơn đầu tiên' : undefined })));
  }),
);
r.post(
  '/vouchers/claim',
  ah(async (req, res) => {
    const code = String(req.body.code ?? '').trim().toUpperCase();
    if (!code) throw new HttpError(400, 'Vui lòng nhập mã voucher');
    const mine = await Voucher.findOne({ code, owner: req.userId });
    if (mine) throw new HttpError(409, 'Bạn đã lưu voucher này');
    const v = await Voucher.findOne({ code, owner: null });
    if (!v) throw new HttpError(404, 'Mã voucher không tồn tại');
    if (v.expiresAt && v.expiresAt < new Date()) throw new HttpError(400, 'Voucher đã hết hạn');
    const { _id, createdAt, updatedAt, ...rest } = v.toObject() as any;
    const saved = await Voucher.create({ ...rest, owner: req.userId, used: false }).catch((e) => {
      if (e?.code === 11000) throw new HttpError(409, 'Bạn đã lưu voucher này'); // unique index: a parallel request won
      throw e;
    });
    res.status(201).json(saved);
  }),
);

// ---------- Pricing (B-27 summary, B-31 savings, order creation) ----------
const SERVICE_FEE = 2000;
const DONATION = 5000;

/** Error the app recognises as "this voucher can't be used" (it then drops the voucher from checkout). */
const voucherError = (status: number, message: string) => new HttpError(status, message, 'VOUCHER');

async function voucherDiscount(v: any, userId: string, lines: { bag: any; qty: number }[], subtotal: number, fee: number) {
  if (v.used) throw voucherError(400, 'Voucher đã được sử dụng');
  if (v.expiresAt && v.expiresAt < new Date()) throw voucherError(400, 'Voucher đã hết hạn');
  if (subtotal < (v.minOrder ?? 0)) throw voucherError(400, `Đơn tối thiểu ${v.minOrder.toLocaleString('vi-VN')}đ để dùng voucher này`);
  if (v.firstOrderOnly && (await hasOrdered(userId))) throw voucherError(400, 'Voucher chỉ dùng cho đơn đầu tiên');
  // A category voucher only discounts the bags of that category.
  const base = lines.filter((l) => !v.category || l.bag.category === v.category).reduce((t, l) => t + l.bag.price * l.qty, 0);
  if (!base) throw voucherError(400, `Voucher chỉ dùng cho túi ${String(v.category).toLowerCase()}`);
  if (v.freeFee) return fee;
  let d = v.percent ? Math.round((base * v.percent) / 100) : v.discount ?? 0;
  if (v.maxDiscount) d = Math.min(d, v.maxDiscount);
  return Math.min(d, base);
}

/** Payment ids the app offers (B-28): e-wallets, QR, cash, a saved card of this buyer, or a one-off card. */
async function checkPayment(userId: string, method: unknown) {
  const id = String(method ?? 'cash');
  if (['momo', 'zalopay', 'qr', 'cash'].includes(id) || /^card:temp:\d{4}$/.test(id)) return id;
  const cardId = /^card:([0-9a-f]{24})$/.exec(id)?.[1];
  if (cardId && (await User.exists({ _id: userId, 'cards._id': cardId }))) return id;
  throw new HttpError(400, 'Phương thức thanh toán không hợp lệ');
}

/** Checks that every bag can be collected in the chosen slot ("Hôm nay, 19:00 – 19:30"); defaults to the whole window. */
function checkSlot(bags: any[], value: unknown) {
  const slotError = (message: string) => new HttpError(400, message, 'SLOT');
  const start = bags.map((b) => String(b.pickupStart ?? '')).sort().at(-1)!;
  const end = bags.map((b) => String(b.pickupEnd ?? '')).sort()[0];
  const now = vnClock().hhmm;
  const hasTomorrow = bags.some((b) => b.pickupDay === 'tomorrow');
  // Tomorrow's bags go together with today's only once those have moved to tomorrow.
  const mixedDays = hasTomorrow && bags.some((b) => b.pickupDay !== 'tomorrow' && String(b.pickupEnd) > now);
  if (mixedDays || start >= end) throw slotError('Các túi trong giỏ không có giờ nhận chung, vui lòng đặt thành từng đơn');
  // Today's bags move to tomorrow once today's window is over (same rule as B-26).
  const tomorrow = hasTomorrow || end <= now;
  const day = tomorrow ? 'Ngày mai' : 'Hôm nay';
  if (value === undefined || value === null) return `${day}, ${start} – ${end}`;
  const m = /^(Hôm nay|Ngày mai), (\d{2}:\d{2}) – (\d{2}:\d{2})$/.exec(String(value));
  if (!m || m[2] >= m[3]) throw slotError('Khung giờ nhận không hợp lệ');
  if (m[2] < start || m[3] > end) throw slotError(`Khung giờ nhận phải trong khoảng ${start} – ${end}`);
  if (m[1] !== day || (day === 'Hôm nay' && m[3] <= now)) throw slotError('Khung giờ nhận đã qua, vui lòng chọn lại');
  return m[0];
}

type ItemInput = { bagId: string; qty: number };
/** Accepts `items: [{ bagId, qty }]` or the legacy single `bagId` + `qty`. Merges duplicates. */
function readItems(body: any): ItemInput[] {
  const raw: any[] = Array.isArray(body?.items) ? body.items : body?.bagId ? [{ bagId: body.bagId, qty: body.qty }] : [];
  const merged = new Map<string, number>();
  for (const it of raw) {
    const id = String(it?.bagId ?? '');
    if (!Types.ObjectId.isValid(id)) throw new HttpError(400, 'Túi không hợp lệ');
    merged.set(id, (merged.get(id) ?? 0) + Math.max(1, Math.floor(Number(it?.qty) || 1)));
  }
  if (!merged.size) throw new HttpError(400, 'Giỏ hàng trống');
  return [...merged].map(([bagId, qty]) => ({ bagId, qty }));
}

/** Loads the bags, checks they are on sale at one store, and prices the order. */
async function priceOrder(userId: string, body: any) {
  const items = readItems(body);
  const bags = await Bag.find({ _id: { $in: items.map((i) => i.bagId) } });
  const lines = items.map((it) => {
    const bag = bags.find((b) => String(b._id) === it.bagId);
    if (!bag || bag.status !== 'active') throw new HttpError(400, `${bag?.title ?? 'Một túi'} hiện không còn bán`);
    if (bag.quantity < it.qty) throw new HttpError(400, `${bag.title} chỉ còn ${bag.quantity} túi`);
    return { bag, qty: it.qty };
  });
  if (new Set(lines.map((l) => String(l.bag.store))).size > 1) throw new HttpError(400, 'Mỗi đơn chỉ gồm túi của một cửa hàng');
  if (!(await Store.exists({ _id: lines[0].bag.store, status: 'approved' }))) throw new HttpError(400, 'Cửa hàng hiện chưa nhận đơn');
  const subtotal = lines.reduce((t, l) => t + l.bag.price * l.qty, 0);
  const serviceFee = SERVICE_FEE;
  const donation = body?.donate ? DONATION : 0;
  let voucher: any = null;
  if (body?.voucherId) {
    if (!Types.ObjectId.isValid(String(body.voucherId))) throw voucherError(404, 'Không tìm thấy voucher');
    voucher = await Voucher.findOne({ _id: String(body.voucherId), owner: userId });
    if (!voucher) throw voucherError(404, 'Không tìm thấy voucher');
  }
  const discount = voucher ? await voucherDiscount(voucher, userId, lines, subtotal, serviceFee) : 0;
  const kg = Math.round(lines.reduce((t, l) => t + (l.bag.weightKg ?? 1) * l.qty, 0) * 10) / 10;
  return { lines, voucher, subtotal, serviceFee, donation, discount, total: subtotal + serviceFee + donation - discount, kg };
}

r.post(
  '/quote',
  requireRole('buyer'),
  ah(async (req, res) => {
    const { lines, voucher, ...price } = await priceOrder(String(req.userId), req.body);
    res.json({ ...price, bags: lines.reduce((t, l) => t + l.qty, 0) });
  }),
);

// ---------- Buyer: create order (B-25 → B-33) ----------
r.post(
  '/',
  requireRole('buyer'),
  ah(async (req, res) => {
    // Validate everything before touching stock or the voucher.
    const { note } = req.body ?? {};
    if (note !== undefined && note !== null && typeof note !== 'string') throw new HttpError(400, 'Ghi chú không hợp lệ');
    const paymentMethod = await checkPayment(String(req.userId), req.body?.paymentMethod);
    const priced = await priceOrder(String(req.userId), req.body);
    const { lines, voucher } = priced;
    const pickupSlot = checkSlot(lines.map((l) => l.bag), req.body?.pickupSlot);

    // The buyer confirmed a specific total; if a price changed since, ask again instead of charging something else.
    const { expectedTotal } = req.body;
    if (typeof expectedTotal === 'number' && expectedTotal !== priced.total)
      throw new HttpError(409, `Tổng tiền vừa thay đổi thành ${priced.total.toLocaleString('vi-VN')}đ, vui lòng kiểm tra lại đơn`);

    // Reserve every bag atomically; undo everything if a later step fails (two buyers, last bag…).
    const reserved: { id: any; qty: number }[] = [];
    const first = lines[0].bag;
    let voucherTaken = false;
    let order;
    try {
      for (const { bag, qty } of lines) {
        const left = await Bag.findOneAndUpdate({ _id: bag._id, status: 'active', quantity: { $gte: qty } }, { $inc: { quantity: -qty } }, { new: true });
        if (!left) throw new HttpError(409, `${bag.title} vừa hết, vui lòng cập nhật giỏ hàng`);
        reserved.push({ id: bag._id, qty });
        if (left.quantity === 0) await Bag.updateOne({ _id: bag._id, quantity: 0 }, { status: 'soldout' });
      }
      // Mark the voucher used only if nobody used it in the meantime.
      if (voucher) {
        voucherTaken = !!(await Voucher.findOneAndUpdate({ _id: voucher._id, used: false }, { used: true }));
        if (!voucherTaken) throw voucherError(409, 'Voucher đã được sử dụng');
      }

      order = await Order.create({
        code: 'FS' + randomCode(6),
        buyer: req.userId,
        store: first.store,
        bag: first._id,
        qty: lines.reduce((t, l) => t + l.qty, 0),
        items: lines.map(({ bag, qty }) => ({
          bag: bag._id,
          title: bag.title,
          image: bag.image,
          price: bag.price,
          originalPrice: bag.originalPrice,
          weightKg: bag.weightKg,
          qty,
        })),
        subtotal: priced.subtotal,
        serviceFee: priced.serviceFee,
        donation: priced.donation,
        discount: priced.discount,
        total: priced.total,
        pickupSlot,
        paymentMethod,
        voucher: voucher?._id,
        note: note?.trim().slice(0, 500) || undefined,
        pickupCode: randomCode(6),
      });
    } catch (e) {
      await Promise.all(reserved.map((x) => restock(x.id, x.qty)));
      if (voucherTaken) await Voucher.updateOne({ _id: voucher._id }, { used: false });
      throw e;
    }
    const store = await Store.findById(first.store);
    // A notification is read on later days too, so it names the date instead of "Hôm nay" / "Ngày mai".
    const [dayWord, hours] = pickupSlot.split(', ');
    const date = vnDay(new Date(Date.now() + (dayWord === 'Ngày mai' ? 864e5 : 0)));
    await notify(req.userId, 'Đặt hàng thành công', `Đơn ${order.code} tại ${store?.name}. Nhận lúc ${hours} ngày ${date.slice(8, 10)}/${date.slice(5, 7)}.`, 'order');
    if (store?.owner) await notify(store.owner, 'Đơn hàng mới', `${order.qty} túi — ${order.code}`, 'order');
    res.status(201).json(await populateOrder(Order.findById(order._id)));
  }),
);

// ---------- Buyer: list (B-35) ----------
r.get(
  '/',
  ah(async (req, res) => {
    const { status } = req.query as Record<string, string>;
    const filter: any = {};
    if (req.role === 'store') {
      const store = await Store.findOne({ owner: req.userId });
      filter.store = store?._id;
    } else filter.buyer = req.userId;
    if (status) filter.status = { $in: status.split(',') };
    res.json(await populateOrder(Order.find(filter).sort({ createdAt: -1 })));
  }),
);

r.get('/:id', ah(async (req, res) => res.json((await loadOrder(req, String(req.params.id))).order)));

// ---------- Buyer: cancel (B-39) ----------
r.post(
  '/:id/cancel',
  ah(async (req, res) => {
    const { order: before, isBuyer } = await loadOrder(req, String(req.params.id));
    if (!['pending', 'ready'].includes(before.status)) throw new HttpError(400, 'Không thể hủy đơn hàng này');
    const reason = String(req.body.reason ?? '').trim();
    if (isBuyer && !reason) throw new HttpError(400, 'Vui lòng chọn lý do hủy đơn');
    // B-39: free cancel while the store is preparing; once the bag is ready the buyer gets 50% back.
    // Cash orders were not paid yet, so nothing is refunded. A store-side cancel always refunds in full.
    const paid = before.paymentMethod === 'cash' ? 0 : before.total;
    const cancelReason = [reason, String(req.body.detail ?? '').trim()].filter(Boolean).join(' — ');
    const refund = !isBuyer || before.status === 'pending' ? paid : Math.round(paid / 2);
    // Like expectedTotal: the store may have finished the bag after the buyer saw the refund.
    const { expectedRefund } = req.body;
    if (typeof expectedRefund === 'number' && expectedRefund !== refund)
      throw new HttpError(409, `Số tiền hoàn vừa thay đổi thành ${refund.toLocaleString('vi-VN')}đ, vui lòng xem lại trước khi hủy`);
    // The refund depends on the status we read, so the order must still be in that exact status.
    const order = await transition(before._id, [before.status], {
      status: 'cancelled',
      refund,
      ...(cancelReason && { cancelReason }),
      cancelledAt: new Date(),
    });
    for (const it of orderItems(order)) await restock(it.bag, it.qty);
    if (order.voucher) await Voucher.updateOne({ _id: order.voucher._id ?? order.voucher, owner: { $ne: null } }, { used: false });
    const store = await Store.findById(order.store._id);
    if (isBuyer && store?.owner) await notify(store.owner, 'Đơn hàng bị hủy', `${order.code}: ${req.body.reason ?? ''}`, 'order');
    if (!isBuyer) await notify(order.buyer._id, 'Cửa hàng đã hủy đơn', `${order.code}: ${req.body.reason ?? ''}`, 'order');
    res.json(order);
  }),
);

// ---------- Store: mark ready (S-11) ----------
r.post(
  '/:id/ready',
  requireRole('store'),
  ah(async (req, res) => {
    const { order: before, isStore } = await loadOrder(req, String(req.params.id));
    if (!isStore) throw new HttpError(403, 'Không có quyền');
    if (before.status !== 'pending') throw new HttpError(400, 'Đơn hàng không ở trạng thái chờ chuẩn bị');
    const order = await transition(before._id, ['pending'], { status: 'ready', readyAt: new Date() });
    await notify(order.buyer._id, 'Túi của bạn đã sẵn sàng', `${order.store.name} đã chuẩn bị xong đơn ${order.code}. Hãy đến nhận nhé!`, 'order');
    res.json(order);
  }),
);

async function completeOrder(before: any) {
  const pts = Math.max(10, Math.floor(before.total / 1000));
  const order = await transition(before._id, ['pending', 'ready'], { status: 'completed', completedAt: new Date(), pointsEarned: pts });
  const items = orderItems(order);
  const kg = orderKg(order);
  const saved = items.reduce((t, it) => t + Math.max(0, ((it.originalPrice ?? 0) - (it.price ?? 0)) * it.qty), 0);
  await User.updateOne(
    { _id: order.buyer._id },
    { $inc: { 'impact.bagsSaved': order.qty, 'impact.kgSaved': kg, 'impact.co2': kg * CO2_PER_KG, 'impact.moneySaved': saved } },
  );
  // The store always earns the bags' price; FoodSave covers vouchers and keeps the fee and donation. For cash orders the
  // store already collected `total` at the counter, so only the difference is settled (the balance may go negative).
  const collected = order.paymentMethod === 'cash' ? order.total : 0;
  await Store.updateOne({ _id: order.store._id }, { $inc: { balance: (order.subtotal ?? order.total) - collected } });
  // The donation counts only once the order is really paid and picked up.
  if (order.donation) await Donation.create({ user: order.buyer._id, amount: order.donation, meals: 0, message: `Góp qua đơn ${order.code}` });
  await addPoints(order.buyer._id, pts, `Giải cứu túi tại ${order.store.name}`);
  await notify(order.buyer._id, 'Nhận túi thành công 🎉', `Bạn vừa giải cứu ${kg.toLocaleString('vi-VN')} kg đồ ăn và nhận ${pts} điểm.`, 'impact');
  return order;
}

// ---------- Store: scan QR / enter code (S-12, S-13) ----------
r.post(
  '/verify-pickup',
  requireRole('store'),
  ah(async (req, res) => {
    const store = await Store.findOne({ owner: req.userId });
    const raw = String(req.body.code ?? '').trim();
    // QR payload is "FOODSAVE:<orderId>:<pickupCode>"; manual entry is the 6-digit code.
    const [, orderId, qrCode] = raw.startsWith('FOODSAVE:') ? raw.split(':') : [];
    const filter: any = { store: store?._id, status: { $in: ['pending', 'ready'] } };
    if (orderId) Object.assign(filter, { _id: orderId, pickupCode: qrCode });
    else filter.pickupCode = raw;
    const order: any = await populateOrder(Order.findOne(filter));
    if (!order) throw new HttpError(404, 'Mã nhận hàng không hợp lệ hoặc đơn đã hoàn thành');
    res.json(await completeOrder(order));
  }),
);
// Buyer-side confirmation is also allowed (B-37b demo without a second phone)
r.post(
  '/:id/complete',
  ah(async (req, res) => {
    const { order } = await loadOrder(req, String(req.params.id));
    if (!['pending', 'ready'].includes(order.status)) throw new HttpError(400, 'Đơn hàng đã kết thúc');
    res.json(await completeOrder(order));
  }),
);

// ---------- Buyer: review (B-40) ----------
r.post(
  '/:id/review',
  ah(async (req, res) => {
    const { order, isBuyer } = await loadOrder(req, String(req.params.id));
    if (!isBuyer) throw new HttpError(403, 'Không có quyền');
    if (order.status !== 'completed') throw new HttpError(400, 'Chỉ đánh giá được đơn đã hoàn thành');
    if (order.reviewed) throw new HttpError(409, 'Bạn đã đánh giá đơn này');
    if (!Number.isFinite(req.body.rating)) throw new HttpError(400, 'Vui lòng chọn số sao');
    const rating = Math.min(5, Math.max(1, Math.round(req.body.rating)));
    const tags = (Array.isArray(req.body.tags) ? req.body.tags : []).filter((t: unknown) => typeof t === 'string').slice(0, 8);
    // Claim the order's single review first, so parallel requests can't create several.
    const claimed = await Order.updateOne({ _id: order._id, reviewed: { $ne: true } }, { reviewed: true });
    if (!claimed.modifiedCount) throw new HttpError(409, 'Bạn đã đánh giá đơn này');
    const review = await Review.create({
      order: order._id,
      buyer: req.userId,
      store: order.store._id,
      rating,
      tags,
      comment: String(req.body.comment ?? '').trim().slice(0, 1000) || undefined,
      images: imagesOf(req.body.images),
      anonymous: !!req.body.anonymous,
    }).catch(async (e) => {
      await Order.updateOne({ _id: order._id }, { reviewed: false });
      throw e;
    });
    await refreshRating(order.store._id);
    await addPoints(req.userId, 5, 'Đánh giá đơn hàng');
    res.status(201).json(review);
  }),
);

// ---------- Buyer: report a problem (B-41) ----------
r.post(
  '/:id/report',
  ah(async (req, res) => {
    const { order, isBuyer } = await loadOrder(req, String(req.params.id));
    if (!isBuyer) throw new HttpError(403, 'Không có quyền');
    const reason = String(req.body.reason ?? '').trim();
    if (!reason) throw new HttpError(400, 'Vui lòng chọn vấn đề bạn gặp phải');
    const report = await Report.create({
      user: req.userId,
      order: order._id,
      reason,
      detail: String(req.body.detail ?? '').trim().slice(0, 2000) || undefined,
      images: imagesOf(req.body.images),
    });
    await notify(req.userId, 'Đã nhận báo cáo', 'FoodSave sẽ phản hồi trong vòng 24 giờ.', 'system');
    res.status(201).json(report);
  }),
);

// ---------- Chat (B-42, S-20): one thread per order ----------
r.get(
  '/:id/messages',
  ah(async (req, res) => {
    const { order } = await loadOrder(req, String(req.params.id));
    res.json(await Message.find({ order: order._id }).sort({ createdAt: 1 }));
  }),
);
r.post(
  '/:id/messages',
  ah(async (req, res) => {
    const { order, isBuyer } = await loadOrder(req, String(req.params.id));
    const text = String(req.body.text ?? '').trim().slice(0, 1000);
    const [image] = imagesOf(req.body.image ? [req.body.image] : []);
    if (!text && !image) throw new HttpError(400, 'Tin nhắn trống');
    const msg = await Message.create({ order: order._id, store: order.store._id, buyer: order.buyer._id, sender: isBuyer ? 'buyer' : 'store', text, image });
    res.status(201).json(msg);
  }),
);

export default r;
