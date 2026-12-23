// B-36 Chi tiết đơn hàng
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Check, MessageCircle, Phone } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { useAuth } from '@/context/auth';
import { MediaImage } from '@/components/cards';
import { paymentInfo } from '@/components/payment';
import { Button, Footer, IconButton, LinkText, Loading, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { money, timeVN } from '@/utils/format';
import { callPhone } from '@/utils/nav';
import { isUpcoming, orderLines, slotLabel } from '@/utils/orders';
import { useClock } from '@/hooks/useClock';

type Step = { title: string; sub?: string; time?: string; state: 'done' | 'current' | 'todo' | 'failed' };

function timeline(o: Order, payLabel: string, online: boolean): Step[] {
  const placed: Step = { title: 'Đã đặt hàng', time: o.createdAt, sub: online ? `Thanh toán ${payLabel} thành công` : 'Thanh toán khi nhận hàng', state: 'done' };
  if (o.status === 'cancelled') {
    return [placed, { title: 'Đã hủy đơn', time: o.cancelledAt, sub: o.cancelReason, state: 'failed' }];
  }
  const rank = { pending: 1, ready: 2, completed: 3 }[o.status];
  const at = (i: number): Step['state'] => (i < rank ? 'done' : i === rank ? 'current' : 'todo');
  return [
    placed,
    { title: 'Cửa hàng xác nhận', time: o.createdAt, sub: `${o.store.name} đang chuẩn bị túi`, state: rank >= 1 ? (rank === 1 ? 'current' : 'done') : 'todo' },
    { title: 'Sẵn sàng để nhận', time: o.readyAt, sub: `Nhận ${slotLabel(o).toLowerCase()}`, state: at(2) },
    { title: 'Đã nhận hàng', time: o.completedAt, sub: o.status === 'completed' ? 'Cảm ơn bạn đã giải cứu đồ ăn!' : 'Quét mã QR tại cửa hàng', state: rank === 3 ? 'done' : 'todo' },
  ];
}

export default function OrderDetail() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { data: order, isLoading, error } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
    // Keep the timeline fresh while the store is preparing.
    refetchInterval: (q) => (q.state.data && isUpcoming(q.state.data) ? 10000 : false),
  });

  if (isLoading) return <Loading />;
  if (!order) {
    return (
      <Screen header={<TopAppBar title="Đơn hàng" />}>
        <Text color={colors.error}>{errorMessage(error)}</Text>
      </Screen>
    );
  }

  const pay = paymentInfo(order.paymentMethod, user);
  const steps = timeline(order, pay.label, pay.online);
  const go = (screen: string) => router.push({ pathname: `/buyer/order/[id]/${screen}`, params: { id: order._id } });
  const extra = (order.serviceFee ?? 0) + (order.donation ?? 0);

  const footer = isUpcoming(order) ? (
    <Footer style={s.footer}>
      <Button label="Xem mã QR nhận hàng" onPress={() => go('qr')} />
      <View style={{ alignItems: 'center' }}>
        <LinkText color={colors.error} onPress={() => go('cancel')}>
          Hủy đơn hàng
        </LinkText>
      </View>
    </Footer>
  ) : order.status === 'completed' ? (
    <Footer style={s.footer}>
      {!order.reviewed && <Button label="Đánh giá đơn hàng" onPress={() => go('review')} />}
      <View style={{ alignItems: 'center' }}>
        <LinkText color={colors.textSecondary} onPress={() => go('report')}>
          Báo cáo vấn đề
        </LinkText>
      </View>
    </Footer>
  ) : undefined;

  return (
    <Screen padded={false} header={<TopAppBar title={`Đơn #${order.code}`} />} footer={footer}>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.card}>
          {steps.map((st, i) => (
            <Row key={st.title} gap={12} style={{ alignItems: 'flex-start' }}>
              <View style={{ alignItems: 'center' }}>
                <StepDot state={st.state} />
                {i < steps.length - 1 && <View style={[s.line, st.state === 'done' && { backgroundColor: colors.primary500 }]} />}
              </View>
              <View style={{ flex: 1, paddingBottom: i < steps.length - 1 ? 16 : 0 }}>
                <Text variant="bodyMedium" color={st.state === 'todo' ? colors.textTertiary : st.state === 'failed' ? colors.error : colors.text}>
                  {st.title}
                </Text>
                {!!st.sub && (
                  <Text variant="caption" color={st.state === 'current' ? colors.primary500 : colors.textSecondary}>
                    {st.time && st.state !== 'todo' && st.state !== 'current' ? `${timeVN(st.time)} · ` : ''}
                    {st.sub}
                  </Text>
                )}
              </View>
            </Row>
          ))}
        </View>

        <Row gap={12} style={s.card}>
          <MediaImage uri={order.store.logo} caption="Logo" style={s.logo} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium" numberOfLines={1}>
              {order.store.name}
            </Text>
            <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {order.store.address}
            </Text>
          </View>
          <IconButton icon={MessageCircle} size={20} color={colors.primary500} bg={colors.primary50} onPress={() => go('chat')} />
          {!!order.store.phone && (
            <IconButton icon={Phone} size={20} color={colors.primary500} bg={colors.primary50} onPress={() => callPhone(order.store.phone)} />
          )}
        </Row>

        <View style={s.card}>
          {orderLines(order).map((it) => (
            <Line key={it.bag ?? it.title} label={`${it.qty} × ${it.title}`} value={money(it.price * it.qty)} />
          ))}
          {extra > 0 && <Line label={order.donation ? 'Phí dịch vụ + quyên góp' : 'Phí dịch vụ'} value={money(extra)} />}
          {!!order.discount && <Line label={`Voucher ${order.voucher?.code ?? ''}`.trim()} value={`-${money(order.discount)}`} green />}
          <View style={s.divider} />
          <Row between>
            <Text variant="bodyS" color={colors.textSecondary}>
              {order.status === 'cancelled' ? 'Tổng đơn' : pay.online ? `Đã thanh toán (${pay.label})` : 'Trả khi nhận (tiền mặt)'}
            </Text>
            <Text variant="h3" color={colors.primary500}>
              {money(order.total)}
            </Text>
          </Row>
          {order.status === 'cancelled' && pay.online && <Line label="Đã hoàn lại" value={money(order.refund ?? 0)} green />}
          {!!order.note && (
            <Text variant="caption" color={colors.textSecondary}>
              Ghi chú: {order.note}
            </Text>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function StepDot({ state }: { state: Step['state'] }) {
  if (state === 'done' || state === 'failed')
    return (
      <View style={[s.dot, { backgroundColor: state === 'failed' ? colors.error : colors.primary500 }]}>
        <Check size={14} color={colors.onPrimary} strokeWidth={3} />
      </View>
    );
  if (state === 'current')
    return (
      <View style={[s.dot, { borderWidth: 2, borderColor: colors.primary500, backgroundColor: colors.surface }]}>
        <View style={s.inner} />
      </View>
    );
  return <View style={[s.dot, { borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface }]} />;
}

function Line({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <Row between gap={12}>
      <Text variant="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="bodyS" color={green ? colors.primary500 : colors.text}>
        {value}
      </Text>
    </Row>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 12 },
  card: { padding: 16, gap: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  inner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary500 },
  line: { width: 2, flex: 1, minHeight: 16, backgroundColor: colors.border, marginVertical: 2 },
  logo: { width: 48, height: 48 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
