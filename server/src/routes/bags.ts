import { Router } from 'express';
import { Bag, Types } from '../models';
import { ah, HttpError } from '../middleware/auth';
import { distanceKm, escapeRegex, openState, PUBLIC_STORE, slotOf, vnClock } from '../utils';

const r = Router();

const list = (v?: string) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);

/**
 * B-13/B-14/B-15/B-17/B-18: list surprise bags.
 * Query: q, category (comma list), minPrice, maxPrice, minRating, maxDistance, slots (morning,noon,afternoon,evening),
 * openNow=1, includeSoldOut=1, store, sort (near|cheap|rating|ending), lat, lng
 */
r.get(
  '/',
  ah(async (req, res) => {
    const { q, category, minPrice, maxPrice, minRating, maxDistance, sort, store, includeSoldOut, slots, openNow } = req.query as Record<string, string>;
    const filter: any = includeSoldOut ? { status: { $ne: 'paused' } } : { status: 'active', quantity: { $gt: 0 } };
    const cats = list(category);
    if (cats.length) filter.category = { $in: cats };
    if (minPrice || maxPrice) filter.price = { ...(minPrice && { $gte: Number(minPrice) }), ...(maxPrice && { $lte: Number(maxPrice) }) };
    if (store) {
      if (!Types.ObjectId.isValid(store)) throw new HttpError(404, 'Không tìm thấy cửa hàng');
      filter.store = store;
    }
    let bags = await Bag.find(filter).populate('store', PUBLIC_STORE).lean();
    bags = bags.filter((b: any) => b.store && b.store.status === 'approved');
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      bags = bags.filter((b: any) => re.test(b.title) || re.test(b.store.name) || re.test(b.category ?? '') || b.contents?.some((c: string) => re.test(c)));
    }
    const wantSlots = list(slots);
    if (wantSlots.length) bags = bags.filter((b: any) => wantSlots.includes(slotOf(b.pickupStart) ?? ''));
    if (openNow) bags = bags.filter((b: any) => openState(b.store.openingHours).openNow);
    const p = req.query.lat ? { lat: Number(req.query.lat), lng: Number(req.query.lng) } : undefined;
    let out = bags.map((b: any) => ({ ...b, distance: distanceKm(p, b.store.location) }));
    if (minRating) out = out.filter((b: any) => (b.store.rating ?? 0) >= Number(minRating));
    if (maxDistance) out = out.filter((b) => b.distance === undefined || b.distance <= Number(maxDistance));
    // Bags for tomorrow, or whose window is already over today, come after the ones ending soon.
    const now = vnClock().hhmm;
    const endKey = (b: any) => `${b.pickupDay === 'tomorrow' || String(b.pickupEnd) <= now ? 1 : 0}${b.pickupEnd}`;
    const sorters: Record<string, (a: any, b: any) => number> = {
      near: (a, b) => (a.distance ?? 99) - (b.distance ?? 99),
      cheap: (a, b) => a.price - b.price,
      rating: (a, b) => (b.store.rating ?? 0) - (a.store.rating ?? 0),
      ending: (a, b) => endKey(a).localeCompare(endKey(b)),
    };
    out.sort(sorters[sort] ?? sorters.near);
    res.json(out);
  }),
);

r.get(
  '/:id',
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) throw new HttpError(404, 'Không tìm thấy túi');
    const bag: any = await Bag.findById(req.params.id).populate('store', PUBLIC_STORE).lean();
    if (!bag) throw new HttpError(404, 'Không tìm thấy túi');
    const p = req.query.lat ? { lat: Number(req.query.lat), lng: Number(req.query.lng) } : undefined;
    res.json({ ...bag, distance: distanceKm(p, bag.store?.location) });
  }),
);

export default r;
