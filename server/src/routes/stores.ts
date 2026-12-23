import { Router } from 'express';
import { Store, Bag, Review, Order, User, Withdrawal, Types } from '../models';
import { ah, requireAuth, requireRole, HttpError, AuthRequest } from '../middleware/auth';
import { distanceKm, escapeRegex, notify, openState, orderItems, orderKg, PUBLIC_STORE, vnDay, vnMidnight } from '../utils';

const r = Router();

const point = (q: any) => (q.lat && q.lng ? { lat: Number(q.lat), lng: Number(q.lng) } : undefined);

/** The store earns the bags' price; service fee, donation and voucher discount are FoodSave's side. */
const storeIncome = (o: { subtotal?: number | null; total?: number | null }) => o.subtotal ?? o.total ?? 0;

/** Pickup hours must be "HH:mm" within one day; the slot picker (B-26) and order checks rely on it. */
function checkHours(start: unknown, end: unknown) {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!time.test(String(start)) || !time.test(String(end)) || String(start) >= String(end))
    throw new HttpError(400, 'Giờ nhận không hợp lệ: cần giờ bắt đầu trước giờ kết thúc trong cùng ngày');
}

async function myStore(req: AuthRequest) {
  const store = await Store.findOne({ owner: req.userId });
  if (!store) throw new HttpError(404, 'Bạn chưa đăng ký cửa hàng');
  return store;
}

// ================= Store owner (role=store) — declared before /:id =================
const owner = Router();
owner.use(requireAuth, requireRole('store'));

// S-01/S-02: register partner store (auto-approved since there's no admin app yet)
owner.post(
  '/',
  ah(async (req, res) => {
    const exists = await Store.findOne({ owner: req.userId });
    if (exists) throw new HttpError(409, 'Tài khoản này đã có cửa hàng');
    const { name, category, address, phone, description, location } = req.body ?? {};
    if (!name || !address) throw new HttpError(400, 'Vui lòng nhập tên và địa chỉ cửa hàng');
    const store = await Store.create({
      owner: req.userId,
      name,
      category,
      address,
      phone,
      description,
      location: location ?? { lat: 16.0544, lng: 108.2022 },
      status: 'pending',
      openingHours: defaultHours(),
    });
    res.status(201).json(store);
  }),
);
owner.get('/', ah(async (req, res) => res.json(await myStore(req))));
owner.patch(
  '/',
  ah(async (req, res) => {
    const store = await myStore(req);
    const fields = ['name', 'category', 'description', 'address', 'phone', 'location', 'cover', 'logo', 'openingHours', 'settings', 'documents', 'status'];
    for (const f of fields) if (req.body?.[f] !== undefined) (store as any)[f] = req.body[f];
    // Demo: submitting documents approves the store immediately.
    if (req.body?.documents) {
      store.status = 'approved';
      store.verified = true;
    }
    await store.save();
    res.json(store);
  }),
);

// S-04 dashboard
owner.get(
  '/dashboard',
  ah(async (req, res) => {
    const store = await myStore(req);
    const start = vnMidnight();
    const [todayOrders, pending, ready, activeBags, recent] = await Promise.all([
      Order.find({ store: store._id, createdAt: { $gte: start }, status: { $ne: 'cancelled' } }).populate('bag', 'weightKg'),
      Order.countDocuments({ store: store._id, status: 'pending' }),
      Order.countDocuments({ store: store._id, status: 'ready' }),
      Bag.countDocuments({ store: store._id, status: 'active' }),
      Order.find({ store: store._id, status: { $in: ['pending', 'ready'] } })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('buyer', 'name avatar')
        .populate('bag', 'title image'),
    ]);
    const revenueToday = todayOrders.reduce((s, o) => s + storeIncome(o), 0);
    const bagsToday = todayOrders.reduce((s, o) => s + (o.qty ?? 0), 0);
    res.json({ store, revenueToday, bagsToday, pending, ready, activeBags, recent, kgSaved: todayOrders.reduce((s, o) => s + orderKg(o), 0) });
  }),
);

// S-15/S-16 revenue
owner.get(
  '/revenue',
  ah(async (req, res) => {
    const store = await myStore(req);
    const days = Number(req.query.days ?? 7);
    const from = vnMidnight(days - 1); // same days as the chart, so the bars add up to the total
    const orders = await Order.find({ store: store._id, status: 'completed', createdAt: { $gte: from } }).populate('bag', 'title');
    const byDay: Record<string, { revenue: number; orders: number }> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = vnDay(new Date(Date.now() - i * 864e5));
      byDay[d] = { revenue: 0, orders: 0 };
    }
    const byBag: Record<string, { title: string; qty: number; revenue: number }> = {};
    for (const o of orders) {
      const d = vnDay((o as any).createdAt);
      if (byDay[d]) {
        byDay[d].revenue += storeIncome(o);
        byDay[d].orders += 1;
      }
      const lines = orderItems(o);
      for (const it of lines) {
        const t = it.title ?? 'Khác';
        byBag[t] ??= { title: t, qty: 0, revenue: 0 };
        byBag[t].qty += it.qty;
        byBag[t].revenue += lines.length === 1 ? storeIncome(o) : (it.price ?? 0) * it.qty;
      }
    }
    const total = orders.reduce((s, o) => s + storeIncome(o), 0);
    const all = await Order.find({ store: store._id });
    const cancelled = all.filter((o) => o.status === 'cancelled').length;
    res.json({
      total,
      orders: orders.length,
      bags: orders.reduce((s, o) => s + (o.qty ?? 1), 0),
      balance: store.balance,
      cancelRate: all.length ? cancelled / all.length : 0,
      days: Object.entries(byDay).map(([date, v]) => ({ date, ...v })),
      topBags: Object.values(byBag).sort((a, b) => b.revenue - a.revenue),
    });
  }),
);

// S-17/S-18 reviews + reply
owner.get(
  '/reviews',
  ah(async (req, res) => {
    const store = await myStore(req);
    res.json(hideAnonymous(await Review.find({ store: store._id }).sort({ createdAt: -1 }).populate('buyer', 'name avatar').lean()));
  }),
);
owner.patch(
  '/reviews/:id',
  ah(async (req, res) => {
    const store = await myStore(req);
    const review = await Review.findOneAndUpdate({ _id: req.params.id, store: store._id }, { reply: req.body.reply }, { new: true });
    if (!review) throw new HttpError(404, 'Không tìm thấy đánh giá');
    await notify(review.buyer, 'Cửa hàng đã phản hồi đánh giá', `${store.name}: "${req.body.reply}"`, 'order');
    res.json(hideAnonymous([review.toObject()])[0]);
  }),
);

// S-23 withdraw
owner.get('/withdrawals', ah(async (req, res) => res.json(await Withdrawal.find({ store: (await myStore(req))._id }).sort({ createdAt: -1 }))));
owner.post(
  '/withdrawals',
  ah(async (req, res) => {
    const store = await myStore(req);
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) throw new HttpError(400, 'Số tiền không hợp lệ');
    if (amount > store.balance) throw new HttpError(400, 'Số dư không đủ');
    store.balance -= amount;
    await store.save();
    res.status(201).json(await Withdrawal.create({ store: store._id, amount, bank: req.body.bank }));
  }),
);

// S-05..S-09 bags CRUD
owner.get('/bags', ah(async (req, res) => res.json(await Bag.find({ store: (await myStore(req))._id }).sort({ createdAt: -1 }))));
owner.post(
  '/bags',
  ah(async (req, res) => {
    const store = await myStore(req);
    const { title, price } = req.body ?? {};
    if (!title || !price) throw new HttpError(400, 'Vui lòng nhập tên túi và giá bán');
    checkHours(req.body.pickupStart, req.body.pickupEnd);
    const bag = await Bag.create({ ...req.body, store: store._id });
    // B-22: tell buyers who favorited this store (unless they turned the alert off).
    const fans = await User.find({ favorites: store._id, 'notificationSettings.favoriteNewBags': { $ne: false } }).select('_id');
    await Promise.all(
      fans.map((u) => notify(u._id, 'Túi bất ngờ mới gần bạn!', `${store.name} vừa đăng "${bag.title}" (${bag.quantity} túi), giá chỉ ${bag.price.toLocaleString('vi-VN')}đ.`, 'bag')),
    );
    res.status(201).json(bag);
  }),
);
owner.patch(
  '/bags/:id',
  ah(async (req, res) => {
    const store = await myStore(req);
    const { store: _s, ...rest } = req.body ?? {};
    if ('pickupStart' in rest || 'pickupEnd' in rest) {
      const current = await Bag.findOne({ _id: req.params.id, store: store._id });
      if (!current) throw new HttpError(404, 'Không tìm thấy túi');
      checkHours('pickupStart' in rest ? rest.pickupStart : current.pickupStart, 'pickupEnd' in rest ? rest.pickupEnd : current.pickupEnd);
    }
    const bag = await Bag.findOneAndUpdate({ _id: req.params.id, store: store._id }, rest, { new: true });
    if (!bag) throw new HttpError(404, 'Không tìm thấy túi');
    if (bag.quantity <= 0 && bag.status === 'active') {
      bag.status = 'soldout';
      await bag.save();
    } else if (bag.quantity > 0 && bag.status === 'soldout' && rest.status === undefined) {
      bag.status = 'active'; // restocked
      await bag.save();
    }
    res.json(bag);
  }),
);
owner.delete(
  '/bags/:id',
  ah(async (req, res) => {
    const store = await myStore(req);
    await Bag.deleteOne({ _id: req.params.id, store: store._id });
    res.json({ ok: true });
  }),
);

r.use('/mine', owner);

// ================= Public =================
r.get(
  '/',
  ah(async (req, res) => {
    const { q, category } = req.query as Record<string, string>;
    const filter: any = { status: 'approved' };
    if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
    if (category) filter.category = category;
    const stores = await Store.find(filter).select(PUBLIC_STORE).lean();
    const p = point(req.query);
    const counts = await Bag.aggregate([
      { $match: { status: 'active', quantity: { $gt: 0 } } },
      { $group: { _id: '$store', bags: { $sum: '$quantity' }, minPrice: { $min: '$price' } } },
    ]);
    const map = new Map(counts.map((c) => [String(c._id), c]));
    res.json(
      stores
        .map((s) => ({
          ...s,
          ...openState(s.openingHours as any),
          distance: distanceKm(p, s.location as any),
          bagsLeft: map.get(String(s._id))?.bags ?? 0,
          minPrice: map.get(String(s._id))?.minPrice,
        }))
        .sort((a, b) => (a.distance ?? 99) - (b.distance ?? 99)),
    );
  }),
);

r.get(
  '/:id',
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) throw new HttpError(404, 'Không tìm thấy cửa hàng');
    const store = await Store.findById(req.params.id).select(PUBLIC_STORE).lean();
    if (!store) throw new HttpError(404, 'Không tìm thấy cửa hàng');
    const [bags, reviews, saved] = await Promise.all([
      Bag.find({ store: store._id, status: { $ne: 'paused' } }).sort({ status: 1, createdAt: -1 }),
      Review.find({ store: store._id }).sort({ createdAt: -1 }).limit(20).populate('buyer', 'name avatar').lean().then(hideAnonymous),
      // B-19 impact banner: bags rescued at this store (completed orders).
      Order.find({ store: store._id, status: 'completed' }).select('qty items bag').populate('bag', 'weightKg').lean(),
    ]);
    res.json({
      ...store,
      ...openState(store.openingHours as any),
      distance: distanceKm(point(req.query), store.location as any),
      savedBags: saved.reduce((t, o) => t + (o.qty ?? 1), 0),
      savedKg: Math.round(saved.reduce((t, o) => t + orderKg(o), 0) * 10) / 10,
      bags,
      reviews,
    });
  }),
);

r.get(
  '/:id/reviews',
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) throw new HttpError(404, 'Không tìm thấy cửa hàng');
    const reviews = hideAnonymous(await Review.find({ store: req.params.id }).sort({ createdAt: -1 }).populate('buyer', 'name avatar').lean());
    const dist = [5, 4, 3, 2, 1].map((star) => ({ star, count: reviews.filter((x) => x.rating === star).length }));
    res.json({ reviews, distribution: dist });
  }),
);

/** Drops the buyer and the order (which would reveal the buyer) from anonymous reviews. */
function hideAnonymous<T extends { anonymous?: boolean; buyer?: unknown; order?: unknown }>(list: T[]) {
  return list.map((r) => (r.anonymous ? { ...r, buyer: undefined, order: undefined } : r));
}

export function defaultHours(to = '21:00') {
  const days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  return Object.fromEntries(days.map((d) => [d, { open: true, from: '07:00', to }]));
}

export default r;
