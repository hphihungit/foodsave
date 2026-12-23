// B-33 Đặt hàng thành công
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Check, Leaf } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { Button, Footer, Loading, Row, Screen, Text } from '@/components/ui';
import { colors, radius } from '@/theme';
import { CO2_PER_KG } from '@/utils/constants';
import { money, num } from '@/utils/format';
import { exitFlow } from '@/utils/nav';
import { orderKg, slotLabel } from '@/utils/orders';
import { useClock } from '@/hooks/useClock';

export default function OrderSuccess() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: order, isLoading, error } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });
  const home = () => exitFlow('/buyer/home');

  if (isLoading) return <Loading />;
  if (!order) {
    return (
      <Screen contentStyle={{ justifyContent: 'center', gap: 16 }}>
        <Text color={colors.error} center>
          {errorMessage(error)}
        </Text>
        <Button label="Về trang chủ" onPress={home} />
      </Screen>
    );
  }
  const kg = orderKg(order);

  return (
    <Screen
      bg={colors.surface}
      padded={false}
      footer={
        <Footer>
          <Button label="Xem mã QR nhận hàng" onPress={() => exitFlow({ pathname: '/buyer/order/[id]/qr', params: { id: order._id } })} />
          <Button label="Về trang chủ" variant="secondary" onPress={home} />
        </Footer>
      }
    >
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.halo}>
          <View style={s.check}>
            <Check size={44} color={colors.onPrimary} strokeWidth={3} />
          </View>
        </View>
        <Text variant="h1" center>
          Đặt túi thành công!
        </Text>
        <Text variant="bodyS" color={colors.textSecondary} center>
          {order.store.name} đã nhận đơn. Đến đúng giờ và đưa mã QR cho nhân viên để nhận túi nhé.
        </Text>

        <View style={s.card}>
          <Line label="Mã đơn" value={`#${order.code}`} />
          <Line label="Nhận tại" value={order.store.name} />
          <Line label="Thời gian" value={slotLabel(order)} />
          <View style={s.divider} />
          <Row between>
            <Text variant="bodyS" color={colors.textSecondary}>
              {order.paymentMethod === 'cash' ? 'Thanh toán khi nhận' : 'Đã thanh toán'}
            </Text>
            <Text variant="h3" color={colors.primary500}>
              {money(order.total)}
            </Text>
          </Row>
        </View>

        <Row gap={12} style={s.impact}>
          <Leaf size={20} color={colors.primary500} />
          <Text variant="bodySMedium" color={colors.primary700} style={{ flex: 1 }}>
            Bạn vừa cứu {num(kg)} kg đồ ăn và giảm khoảng {num(kg * CO2_PER_KG)} kg CO₂
          </Text>
        </Row>
      </ScrollView>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Row between gap={12}>
      <Text variant="bodyS" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodySMedium" numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </Row>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, paddingTop: 40, gap: 16, alignItems: 'stretch' },
  halo: { alignSelf: 'center', width: 140, height: 140, borderRadius: 70, backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  check: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.primary500, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 16, gap: 10, borderRadius: radius.lg, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  divider: { height: 1, backgroundColor: colors.border },
  impact: { padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50 },
});
