// B-37b Nhận túi thành công
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Check, Leaf } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { useAuth } from '@/context/auth';
import { Button, Footer, Loading, Row, Screen, Text } from '@/components/ui';
import { colors, radius } from '@/theme';
import { CO2_PER_KG } from '@/utils/constants';
import { dateVN, num, timeVN } from '@/utils/format';
import { exitFlow } from '@/utils/nav';
import { orderKg } from '@/utils/orders';

export default function PickedUp() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { refresh } = useAuth();
  // Points and impact changed on the user.
  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);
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
          {!order.reviewed && <Button label="Đánh giá đơn hàng" onPress={() => router.replace({ pathname: '/buyer/order/[id]/review', params: { id } })} />}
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
          Nhận túi thành công!
        </Text>
        <Text variant="bodyS" color={colors.textSecondary} center>
          {order.store.name} đã xác nhận bạn nhận {order.qty} túi bất ngờ. Chúc bạn ngon miệng!
        </Text>
        <View style={s.card}>
          <Line label="Mã đơn" value={`#${order.code}`} />
          <Line label="Cửa hàng" value={order.store.name} />
          <Line label="Nhận lúc" value={order.completedAt ? `${timeVN(order.completedAt)} · ${dateVN(order.completedAt)}` : ''} />
          <View style={s.divider} />
          <Row between>
            <Text variant="bodyS" color={colors.textSecondary}>
              Điểm thưởng
            </Text>
            <Text variant="h3" color={colors.primary500}>
              +{order.pointsEarned ?? 0} điểm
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
  body: { padding: 20, paddingTop: 40, gap: 16 },
  halo: { alignSelf: 'center', width: 140, height: 140, borderRadius: 70, backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  check: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.primary500, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 16, gap: 10, borderRadius: radius.lg, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  divider: { height: 1, backgroundColor: colors.border },
  impact: { padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50 },
});
