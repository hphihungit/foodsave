import { Notification, PointTx, Review, Store, User } from './models';

export function publicUser(u: any) {
  const obj = typeof u.toObject === 'function' ? u.toObject() : u;
  const { passwordHash, __v, ...rest } = obj;
  return rest;
}

export async function notify(user: any, title: string, body: string, type = 'system') {
  await Notification.create({ user, title, body, type });
}

export async function addPoints(user: any, amount: number, reason: string) {
  if (!amount) return;
  await PointTx.create({ user, type: amount > 0 ? 'earn' : 'spend', amount: Math.abs(amount), reason });
  await User.updateOne({ _id: user }, { $inc: { points: amount } });
}

/** Distance in km between two lat/lng points (haversine). */
export function distanceKm(a?: { lat?: number | null; lng?: number | null } | null, b?: { lat?: number; lng?: number }) {
  if (!a?.lat || !a?.lng || !b?.lat || !b?.lng) return undefined;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)) * 10) / 10;
}

export function randomCode(len = 6, chars = '0123456789') {
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** CO2 avoided per kg of food rescued (rough figure used for the impact UI). */
export const CO2_PER_KG = 2.5;

/** Excludes a store's private fields from anything other users can read. */
export const PUBLIC_STORE = '-balance -documents -settings -owner';

type OrderLine = { bag: any; title?: string; qty: number; weightKg?: number; price?: number; originalPrice?: number };
/** Order lines; orders created before `items` existed fall back to the single (populated) bag. */
export function orderItems(order: any): OrderLine[] {
  if (order.items?.length) return order.items.map((it: any) => ({ ...(it.toObject?.() ?? it), bag: it.bag?._id ?? it.bag }));
  const b = order.bag;
  return [{ bag: b?._id ?? b, title: b?.title, qty: order.qty ?? 1, weightKg: b?.weightKg, price: b?.price, originalPrice: b?.originalPrice }];
}

/** kg of food in an order. */
export const orderKg = (order: any) => Math.round(orderItems(order).reduce((t, it) => t + (it.weightKg ?? 1) * it.qty, 0) * 10) / 10;

/** Recomputes a store's average rating and review count from its reviews. */
export async function refreshRating(store: any) {
  const [stats] = await Review.aggregate([{ $match: { store } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
  await Store.updateOne({ _id: store }, { rating: Math.round((stats?.avg ?? 0) * 10) / 10, reviewCount: stats?.n ?? 0 });
}

const DAY_KEYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
type Hours = Record<string, { open?: boolean; from?: string; to?: string }> | undefined;

/** Day key ("T2"…"CN") and "HH:mm" in Vietnam time, independent of the server's timezone. */
export function vnClock(date = new Date()) {
  const vn = vnDate(date);
  const hhmm = `${String(vn.getUTCHours()).padStart(2, '0')}:${String(vn.getUTCMinutes()).padStart(2, '0')}`;
  return { day: DAY_KEYS[vn.getUTCDay()], hhmm };
}

/** The instant shifted so its UTC fields read as Vietnam time. */
export const vnDate = (date = new Date()) => new Date(date.getTime() + 7 * 3600e3);
/** "2026-12-23" in Vietnam. */
export const vnDay = (date = new Date()) => vnDate(date).toISOString().slice(0, 10);
/** Instant of Vietnam midnight at the start of the day `daysAgo` days before `date`. */
export const vnMidnight = (daysAgo = 0, date = new Date()) => new Date(Date.parse(`${vnDay(date)}T00:00:00+07:00`) - daysAgo * 864e5);

/** Today's opening hours and whether the store is open right now. */
export function openState(hours: Hours, date = new Date()) {
  const { day, hhmm } = vnClock(date);
  const today = hours?.[day];
  if (!today || today.open === false || !today.from || !today.to) return { openNow: false, today: undefined };
  return { openNow: hhmm >= today.from && hhmm < today.to, today: { from: today.from, to: today.to } };
}

/** Pickup start "HH:mm" → time-of-day slot used by the B-18 filter. */
export function slotOf(start?: string) {
  const h = Number(String(start ?? '').slice(0, 2));
  if (Number.isNaN(h)) return undefined;
  return h < 11 ? 'morning' : h < 14 ? 'noon' : h < 17 ? 'afternoon' : 'evening';
}

/** Escapes user input before building a RegExp / $regex. */
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
