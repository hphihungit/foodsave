/** Pickup time helpers for B-26 (slots) and order labels. */

const toMin = (hhmm?: string) => {
  const [h, m] = String(hhmm ?? '').split(':').map(Number);
  return Number.isNaN(h) ? NaN : h * 60 + (m || 0);
};
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export type Slot = { from: string; to: string; label: string };

/** Splits a pickup window into 30-minute slots ("19:00 – 19:30", …). */
export function pickupSlots(start?: string, end?: string, step = 30): Slot[] {
  const a = toMin(start);
  const b = toMin(end);
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return start && end ? [{ from: start, to: end, label: `${start} – ${end}` }] : [];
  const out: Slot[] = [];
  for (let t = a; t < b; t += step) {
    const from = toHHMM(t);
    const to = toHHMM(Math.min(t + step, b));
    out.push({ from, to, label: `${from} – ${to}` });
  }
  return out;
}

/** Same instant shifted so its UTC fields read as Vietnam time; pickup hours are always Vietnam time, like on the server. */
export const vnTime = (d = new Date()) => new Date(d.getTime() + 7 * 3600e3);

/** True when the slot has already ended today. */
export function slotPassed(slot: Slot, now = new Date()) {
  const vn = vnTime(now);
  return toMin(slot.to) <= vn.getUTCHours() * 60 + vn.getUTCMinutes();
}

/** Day a bag can really be collected: once today's window is over it moves to tomorrow (same rule as the server). */
export function pickupDayOf(b: { pickupEnd?: string; pickupDay?: string }): 'today' | 'tomorrow' {
  const over = !!b.pickupEnd && b.pickupEnd <= vnTime().toISOString().slice(11, 16);
  return b.pickupDay === 'tomorrow' || over ? 'tomorrow' : 'today';
}

type Window = { pickupStart?: string; pickupEnd?: string; pickupDay?: string };

/** Window shared by every bag in the cart (latest start, earliest end); empty when the bags have none in common. */
export function commonWindow(windows: Window[]): { start?: string; end?: string } {
  if (pickupConflict(windows)) return {};
  return latestStartEarliestEnd(windows);
}

/** True when the bags can't be collected in one visit: different days or no overlapping hours. */
export function pickupConflict(windows: Window[]) {
  if (windows.length < 2) return false;
  // Tomorrow's bags go together with today's only once those have moved to tomorrow (same rule as the server).
  if (windows.some((w) => w.pickupDay === 'tomorrow') && windows.some((w) => pickupDayOf(w) === 'today')) return true;
  const { start, end } = latestStartEarliestEnd(windows);
  return !!start && !!end && start >= end;
}

function latestStartEarliestEnd(windows: Window[]) {
  const starts = windows.map((w) => w.pickupStart).filter(Boolean) as string[];
  const ends = windows.map((w) => w.pickupEnd).filter(Boolean) as string[];
  return { start: starts.sort()[starts.length - 1], end: ends.sort()[0] };
}

/** "11/11" */
export const dayMonth = (d: Date) => {
  const vn = vnTime(d);
  return `${String(vn.getUTCDate()).padStart(2, '0')}/${String(vn.getUTCMonth() + 1).padStart(2, '0')}`;
};
