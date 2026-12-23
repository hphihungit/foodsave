import type { Order, OrderItem } from '@/api/types';
import { dayMonth, vnTime } from './pickup';

/** Order lines; orders made before `items` existed fall back to the single bag. */
export function orderLines(o: Order): OrderItem[] {
  if (o.items?.length) return o.items;
  const b = o.bag;
  return [{ bag: b?._id, title: b?.title ?? 'Túi bất ngờ', image: b?.image, price: b?.price ?? 0, originalPrice: b?.originalPrice, weightKg: b?.weightKg, qty: o.qty }];
}

/** kg of food rescued by an order. */
export const orderKg = (o: Order) => orderLines(o).reduce((t, it) => t + (it.weightKg ?? 1) * it.qty, 0);

export const isUpcoming = (o: Pick<Order, 'status'>) => o.status === 'pending' || o.status === 'ready';

/** "Hôm nay, 19:30 – 20:00" → 19:30 and 20:00 Vietnam time on the order's day (or the day after for "Ngày mai"). */
export function slotRange(o: Pick<Order, 'pickupSlot' | 'createdAt'>) {
  const m = /(\d{1,2}):(\d{2}) – (\d{1,2}):(\d{2})/.exec(o.pickupSlot ?? '');
  if (!m) return undefined;
  const vn = vnTime(new Date(o.createdAt));
  const day = vn.getUTCDate() + (/ngày mai/i.test(o.pickupSlot ?? '') ? 1 : 0);
  const at = (h: string, min: string) => new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), day, Number(h) - 7, Number(min)));
  return { start: at(m[1], m[2]), end: at(m[3], m[4]) };
}

/**
 * Pickup slot with its day relative to now. `pickupSlot` is worded relative to the day of the order,
 * so "Ngày mai, 18:30 – 19:00" must read "Hôm nay, …" the day after, then "23/12, …".
 */
export function slotLabel(o: Pick<Order, 'pickupSlot' | 'createdAt'>, now = new Date()) {
  const slot = slotRange(o);
  if (!slot) return o.pickupSlot ?? '';
  const day = dayMonth(slot.start);
  const when = day === dayMonth(now) ? 'Hôm nay' : day === dayMonth(new Date(now.getTime() + 864e5)) ? 'Ngày mai' : day;
  return `${when}, ${o.pickupSlot!.replace(/^.*, /, '')}`;
}

/** "FS2041" + pickup code "123456" → "123 456" for reading out at the counter. */
export const spacedCode = (code: string) => code.replace(/(.{3})(?=.)/g, '$1 ');

/** QR payload understood by the store scanner (POST /orders/verify-pickup). */
export const qrPayload = (o: Pick<Order, '_id' | 'pickupCode'>) => `FOODSAVE:${o._id}:${o.pickupCode}`;
