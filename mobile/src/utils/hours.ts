import type { Store } from '@/api/types';
import { vnTime } from './pickup';

/** Keys of `openingHours`, indexed by JS weekday. */
const DAY_KEYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/**
 * Whether the store is open at `at`, computed here (same rule as the server's openState) so it stays right while a screen is open.
 * Labels: "Mở đến 21:00" · "Mở lúc 07:00" · after closing time "Mở lại 07:00 ngày mai" / "Mở lại 07:00 T2" · "Hôm nay nghỉ".
 */
export function openState(store: Pick<Store, 'openingHours'>, at = new Date()): { open: boolean; label: string } {
  const now = vnTime(at);
  const hhmm = now.toISOString().slice(11, 16);
  const hoursOn = (key: string) => {
    const h = store.openingHours?.[key];
    return h && h.open !== false && h.from && h.to ? h : undefined;
  };
  const today = hoursOn(DAY_KEYS[now.getUTCDay()]);
  if (!today) return { open: false, label: 'Hôm nay nghỉ' };
  if (hhmm < today.from) return { open: false, label: `Mở lúc ${today.from}` };
  if (hhmm < today.to) return { open: true, label: `Mở đến ${today.to}` };
  for (let i = 1; i <= 7; i++) {
    const key = DAY_KEYS[(now.getUTCDay() + i) % 7];
    const h = hoursOn(key);
    if (h) return { open: false, label: `Mở lại ${h.from} ${i === 1 ? 'ngày mai' : key}` };
  }
  return { open: false, label: 'Đã đóng cửa' };
}
