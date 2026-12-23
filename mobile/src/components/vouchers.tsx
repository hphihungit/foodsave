// Voucher ticket shared by B-30 (wallet) and B-31 (picker sheet)
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Voucher } from '@/api/types';
import { colors, fonts, radius } from '@/theme';
import { dateVN, money } from '@/utils/format';
import { Text } from './ui';

/** "10K", "15%", "FREE" */
function value(v: Voucher) {
  if (v.freeFee) return 'FREE';
  if (v.percent) return `${v.percent}%`;
  const d = v.discount ?? 0;
  return d >= 1000 ? `${Math.round(d / 1000)}K` : money(d);
}

/** Condition line under the title. */
function condition(v: Voucher) {
  if (v.note) return v.note;
  if (v.minOrder) return `Đơn tối thiểu ${money(v.minOrder)}`;
  return 'Áp dụng mọi đơn hàng';
}

export const isExpired = (v: Voucher) => !!v.expiresAt && new Date(v.expiresAt) < new Date();

/** What a voucher is checked against. */
export type VoucherCart = { subtotal: number; categories: (string | undefined)[] };

/** Why a voucher can't be used for this cart (undefined = usable). */
export function voucherBlocker(v: Voucher, cart?: VoucherCart) {
  if (v.used) return 'Đã dùng';
  if (isExpired(v)) return 'Hết hạn';
  if (v.blocked) return v.blocked;
  if (cart && cart.subtotal < (v.minOrder ?? 0)) return 'Chưa đủ ĐK';
  if (cart && v.category && !cart.categories.includes(v.category)) return 'Không áp dụng';
  return undefined;
}

export function VoucherTicket({
  voucher,
  cart,
  selected,
  action = 'Dùng ngay',
  onPress,
}: {
  voucher: Voucher;
  /** Omit when there is no cart to check against. */
  cart?: VoucherCart;
  selected?: boolean;
  action?: string;
  onPress?: () => void;
}) {
  const blocked = voucherBlocker(voucher, cart);
  const tint = blocked ? colors.textTertiary : colors.primary500;
  return (
    <Pressable
      onPress={onPress}
      disabled={!!blocked || !onPress}
      style={({ pressed }) => [s.ticket, selected && s.selected, blocked && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
    >
      <View style={[s.left, { backgroundColor: blocked ? colors.border : colors.primary500 }]}>
        <Text variant="caption" color={colors.onPrimary}>
          GIẢM
        </Text>
        <Text style={s.value} color={colors.onPrimary}>
          {value(voucher)}
        </Text>
      </View>
      <View style={s.notchTop} />
      <View style={s.notchBottom} />
      <View style={s.body}>
        <Text variant="bodyMedium" numberOfLines={2} color={blocked ? colors.textSecondary : colors.text}>
          {voucher.title ?? voucher.code}
        </Text>
        <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {condition(voucher)}
        </Text>
        <View style={s.footer}>
          <Text variant="caption" color={colors.textTertiary}>
            {voucher.expiresAt ? `HSD: ${dateVN(voucher.expiresAt)}` : voucher.code}
          </Text>
          <Text variant="captionMedium" color={tint}>
            {blocked ?? (selected ? 'Đã chọn ✓' : action)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  ticket: { flexDirection: 'row', minHeight: 96, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  selected: { borderColor: colors.primary500, borderWidth: 1.5 },
  left: { width: 88, alignItems: 'center', justifyContent: 'center' },
  value: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  notchTop: { position: 'absolute', left: 80, top: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.bg },
  notchBottom: { position: 'absolute', left: 80, bottom: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.bg },
  body: { flex: 1, padding: 12, gap: 2 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6 },
});
