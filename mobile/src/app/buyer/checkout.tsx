// B-27 Xác nhận đơn hàng · B-31 Chọn voucher (bottom sheet)
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, MapPin, Ticket, X } from 'lucide-react-native';
import { api, errorCode, errorMessage } from '@/api/client';
import type { Quote, Voucher } from '@/api/types';
import { useAuth } from '@/context/auth';
import { useCart } from '@/context/cart';
import { useCartSync } from '@/hooks/useCartSync';
import { usePlaceOrder } from '@/hooks/usePlaceOrder';
import { PaymentBadge, paymentInfo } from '@/components/payment';
import { voucherBlocker, type VoucherCart, VoucherTicket } from '@/components/vouchers';
import { BottomSheet, Button, Checkbox, Footer, IconButton, LinkText, Loading, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { money } from '@/utils/format';

export default function CheckoutScreen() {
  const { user } = useAuth();
  const cart = useCart();
  useCartSync();
  const { checkout, setCheckout } = cart;
  const store = cart.items[0]?.bag.store;
  const pay = paymentInfo(checkout.payment, user);
  const place = usePlaceOrder();
  const [sheet, setSheet] = useState(false);
  // One press opens one screen / sends one order; released when this screen is in front again.
  const pressed = useRef(false);
  useFocusEffect(
    useCallback(() => {
      pressed.current = false;
    }, []),
  );

  const items = cart.items.map((i) => ({ bagId: i.bag._id, qty: i.qty }));
  const quote = useQuery({
    queryKey: ['quote', items, checkout.voucherId, checkout.donate],
    queryFn: async () => (await api.post<Quote>('/orders/quote', { items, voucherId: checkout.voucherId, donate: checkout.donate })).data,
    enabled: items.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const vouchers = useQuery({
    queryKey: ['vouchers'],
    queryFn: async () => (await api.get<Voucher[]>('/orders/vouchers')).data,
  });
  const voucher = vouchers.data?.find((v) => v._id === checkout.voucherId);

  // A voucher that no longer fits (cart changed, expired…) is dropped with a message. Other errors (network, stock) keep it.
  useEffect(() => {
    if (quote.isError && checkout.voucherId && errorCode(quote.error) === 'VOUCHER') {
      Alert.alert('Không dùng được voucher', errorMessage(quote.error));
      setCheckout({ voucherId: undefined });
    }
  }, [quote.isError, quote.error, checkout.voucherId, setCheckout]);

  if (!cart.items.length) {
    return (
      <Screen header={<TopAppBar title="Xác nhận đơn hàng" />}>
        <Text color={colors.textSecondary}>Giỏ hàng đang trống.</Text>
      </Screen>
    );
  }

  const q = quote.data;
  // While a new quote loads, the previous total is still on screen but must not be payable.
  const quoted = !!q && !quote.isPlaceholderData;
  // B-26 comes back here instead of opening a second checkout.
  const changeSlot = () => router.push({ pathname: '/buyer/pickup', params: { from: 'checkout' } });
  const submit = () => {
    if (!q || pressed.current) return;
    pressed.current = true;
    if (!checkout.slot) return changeSlot();
    if (pay.online) return router.push({ pathname: '/buyer/paying', params: { total: String(q.total) } });
    place.mutate(q.total, { onSettled: () => (pressed.current = false) });
  };

  return (
    <Screen
      padded={false}
      header={<TopAppBar title="Xác nhận đơn hàng" />}
      footer={
        <Footer style={s.footer}>
          <Button
            label={quoted ? `${pay.online ? 'Thanh toán' : 'Đặt hàng'} ${money(q.total)}` : quote.isError ? 'Chưa tính được tiền' : 'Đang tính tiền…'}
            disabled={!quoted || quote.isError}
            loading={place.busy}
            onPress={submit}
          />
        </Footer>
      }
    >
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.card}>
          <Row between>
            <Row gap={8}>
              <MapPin size={18} color={colors.primary500} />
              <Text variant="bodyMedium">Nhận tại cửa hàng</Text>
            </Row>
            <LinkText onPress={changeSlot}>Đổi</LinkText>
          </Row>
          <Text variant="bodyS" color={colors.textSecondary}>
            {store?.name} · {store?.address}
          </Text>
          <Text variant="bodySMedium">{checkout.slot ?? 'Chưa chọn giờ nhận'}</Text>
        </View>

        <View style={s.card}>
          <Text variant="bodyMedium">Sản phẩm ({cart.count})</Text>
          {cart.items.map(({ bag, qty }) => (
            <Row key={bag._id} between gap={12}>
              <Text variant="bodyS" numberOfLines={1} style={{ flex: 1 }}>
                {qty} × {bag.title}
              </Text>
              <Text variant="bodyS">{money(bag.price * qty)}</Text>
            </Row>
          ))}
        </View>

        <View style={[s.card, { paddingVertical: 4 }]}>
          <Pressable onPress={() => router.push('/buyer/payment')} style={s.rowBtn}>
            <PaymentBadge info={pay} size={36} />
            <Text variant="bodyMedium" style={{ flex: 1 }}>
              {pay.label}
            </Text>
            <ChevronRight size={20} color={colors.textTertiary} />
          </Pressable>
          <View style={s.divider} />
          <Pressable onPress={() => setSheet(true)} style={s.rowBtn}>
            <Ticket size={22} color={colors.primary500} />
            <Text variant="bodyMedium" style={{ flex: 1 }} color={voucher ? colors.text : colors.textSecondary}>
              {voucher ? voucher.code : 'Chọn voucher'}
            </Text>
            {!!q?.discount && (
              <Text variant="bodySMedium" color={colors.primary500}>
                -{money(q.discount)}
              </Text>
            )}
            <ChevronRight size={20} color={colors.textTertiary} />
          </Pressable>
        </View>

        <Pressable onPress={() => setCheckout({ donate: !checkout.donate })} style={s.donate}>
          <Checkbox checked={checkout.donate} onPress={() => setCheckout({ donate: !checkout.donate })} />
          <Text variant="bodySMedium" color={colors.primary700} style={{ flex: 1 }}>
            Góp thêm 5.000đ vào Quỹ suất ăn 0 đồng
          </Text>
        </Pressable>

        <View style={s.card}>
          {quote.isError ? (
            <>
              <Text variant="bodyS" color={colors.error}>
                {errorMessage(quote.error)}
              </Text>
              <LinkText onPress={() => quote.refetch()}>Thử lại</LinkText>
            </>
          ) : !q ? (
            <Loading style={{ flex: 0, padding: 8 }} />
          ) : (
            <>
              <Line label="Tạm tính" value={money(q.subtotal)} />
              <Line label="Phí dịch vụ" value={money(q.serviceFee)} />
              {!!q.donation && <Line label="Quyên góp" value={money(q.donation)} />}
              {!!q.discount && <Line label="Voucher" value={`-${money(q.discount)}`} green />}
              <View style={s.divider} />
              <Row between>
                <Text variant="bodyMedium">Tổng thanh toán</Text>
                <Text variant="h2" color={colors.primary500}>
                  {money(q.total)}
                </Text>
              </Row>
            </>
          )}
        </View>
      </ScrollView>

      <VoucherSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        error={vouchers.isError && !vouchers.data ? errorMessage(vouchers.error) : undefined}
        onRetry={() => vouchers.refetch()}
        vouchers={(vouchers.data ?? []).filter((v) => !v.used)}
        cart={{ subtotal: cart.subtotal, categories: cart.items.map((i) => i.bag.category) }}
        items={items}
        donate={checkout.donate}
        value={checkout.voucherId}
        onApply={(voucherId) => {
          setCheckout({ voucherId });
          setSheet(false);
        }}
      />
    </Screen>
  );
}

function Line({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <Row between>
      <Text variant="bodyS" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodyS" color={green ? colors.primary500 : colors.text}>
        {value}
      </Text>
    </Row>
  );
}

// ---------------------------------------------------------------- B-31
function VoucherSheet({
  visible,
  onClose,
  error,
  onRetry,
  vouchers,
  cart,
  items,
  donate,
  value,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  /** Set when the vouchers could not be loaded. */
  error?: string;
  onRetry: () => void;
  vouchers: Voucher[];
  cart: VoucherCart;
  items: { bagId: string; qty: number }[];
  donate: boolean;
  value?: string;
  onApply: (voucherId?: string) => void;
}) {
  const [picked, setPicked] = useState(value);
  useEffect(() => {
    if (visible) setPicked(value);
  }, [visible, value]);
  const usable = vouchers.filter((v) => !voucherBlocker(v, cart));
  // Savings for the picked voucher, priced by the server. Shares the B-27 quote cache, so it must cache the full Quote.
  const saving = useQuery({
    queryKey: ['quote', items, picked, donate],
    queryFn: async () => (await api.post<Quote>('/orders/quote', { items, voucherId: picked, donate })).data,
    select: (q) => q.discount,
    enabled: visible && !!picked,
    retry: false,
  });

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Chọn voucher"
      right={<IconButton icon={X} onPress={onClose} />}
      footer={
        <Row gap={16}>
          <View>
            <Text variant="caption" color={colors.textSecondary}>
              Tiết kiệm
            </Text>
            <Text variant="h3" color={colors.primary500}>
              {money(picked ? saving.data ?? 0 : 0)}
            </Text>
          </View>
          <Button label="Áp dụng voucher" onPress={() => onApply(picked)} style={{ flex: 1 }} full={false} />
        </Row>
      }
    >
      <Text variant="bodyS" color={colors.textSecondary}>
        {usable.length} voucher áp dụng được cho đơn {money(cart.subtotal)}
      </Text>
      {vouchers.map((v) => (
        <VoucherTicket key={v._id} voucher={v} cart={cart} selected={picked === v._id} onPress={() => setPicked(picked === v._id ? undefined : v._id)} />
      ))}
      {!!error && (
        <>
          <Text variant="bodyS" color={colors.error}>
            {error}
          </Text>
          <LinkText onPress={onRetry}>Thử lại</LinkText>
        </>
      )}
      {!error && !vouchers.length && (
        <Text color={colors.textSecondary} center>
          Bạn chưa có voucher nào.
        </Text>
      )}
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 12 },
  card: { padding: 16, gap: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  rowBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  donate: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50 },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
