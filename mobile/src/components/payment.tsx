// Payment method badge + labels (B-27, B-28, B-36)
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { User } from '@/api/types';
import { brand, colors, fonts, radius } from '@/theme';
import { money } from '@/utils/format';
import { Text } from './ui';

export type PaymentInfo = { label: string; sub?: string; badge: string; color: string; online: boolean; errorCode: string };

/** Demo e-wallet balance shown under MoMo (no real wallet linking). */
const MOMO_BALANCE = 1_250_000;

/**
 * Method id → display info. Ids: 'momo' | 'zalopay' | 'qr' | 'cash' | 'card:<savedCardId>' | 'card:temp:<last4>'.
 */
export function paymentInfo(method: string | undefined, user?: User | null): PaymentInfo {
  if (method?.startsWith('card:')) {
    const [, a, b] = method.split(':');
    const card = a === 'temp' ? { brand: 'Thẻ', last4: b } : user?.cards.find((c) => c._id === a);
    const name = card?.brand ?? 'Thẻ';
    return {
      label: `${name === 'Thẻ' ? 'Thẻ' : `Thẻ ${name}`} •••• ${card?.last4 ?? '••••'}`,
      sub: a === 'temp' ? 'Chỉ dùng cho đơn này' : 'Thẻ đã lưu',
      badge: name === 'Mastercard' ? 'MC' : name === 'Visa' ? 'VISA' : 'CARD',
      color: name === 'Mastercard' ? brand.mastercard : brand.visa,
      online: true,
      errorCode: 'CARD_DECLINED',
    };
  }
  switch (method) {
    case 'zalopay':
      return { label: 'ZaloPay', sub: 'Liên kết ví ZaloPay', badge: 'Zalo\nPay', color: brand.zalopay, online: true, errorCode: 'ZALOPAY_TIMEOUT' };
    case 'qr':
      return { label: 'Chuyển khoản QR', sub: 'Quét mã bằng app ngân hàng', badge: 'QR', color: colors.primary500, online: true, errorCode: 'QR_EXPIRED' };
    case 'cash':
      return { label: 'Tiền mặt khi nhận', sub: 'Trả trực tiếp tại cửa hàng', badge: 'VNĐ', color: colors.warning, online: false, errorCode: '' };
    default:
      return { label: 'Ví MoMo', sub: `Số dư ${money(MOMO_BALANCE)}`, badge: 'MoMo', color: brand.momo, online: true, errorCode: 'MOMO_TIMEOUT' };
  }
}

export function PaymentBadge({ info, size = 40 }: { info: PaymentInfo; size?: number }) {
  return (
    <View style={[s.badge, { width: size, height: size, backgroundColor: info.color }]}>
      <Text center style={[s.text, { fontSize: info.badge.length > 4 ? 9 : 11 }]} color={colors.onPrimary}>
        {info.badge}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fonts.bold, lineHeight: 12 },
});
