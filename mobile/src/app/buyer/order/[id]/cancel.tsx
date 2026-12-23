// B-39 Hủy đơn hàng
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { useAuth } from '@/context/auth';
import { OrderPending } from '@/components/orders';
import { paymentInfo } from '@/components/payment';
import { Button, Footer, Input, Radio, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { money } from '@/utils/format';

const REASONS = ['Tôi không thể đến đúng giờ', 'Tôi muốn đổi sang khung giờ khác', 'Tôi đặt nhầm cửa hàng hoặc túi', 'Tôi tìm được lựa chọn khác', 'Lý do khác'];

export default function CancelOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState('');

  const query = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });
  const order = query.data;
  const cancel = useMutation({
    /** `expectedRefund` is the refund shown on screen; the server refuses if the store changed the order's status since. */
    mutationFn: async (expectedRefund: number) => (await api.post<Order>(`/orders/${id}/cancel`, { reason, detail: detail.trim() || undefined, expectedRefund })).data,
    onSuccess: ({ refund: back }) => {
      for (const key of ['orders', 'order', 'bags', 'bag', 'stores', 'store', 'vouchers']) qc.invalidateQueries({ queryKey: [key] });
      Alert.alert('Đã hủy đơn hàng', back ? `Bạn được hoàn ${money(back)} trong 1–3 ngày làm việc.` : 'Túi đã được trả lại cho cửa hàng.');
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: ['order', id] }); // the status (and refund) may have changed
      Alert.alert('Không hủy được đơn', errorMessage(e));
    },
  });

  if (!order) return <OrderPending title="Hủy đơn hàng" query={query} />;
  const pay = paymentInfo(order.paymentMethod, user);
  // Same rule as the server: full refund while preparing, 50% once the bag is ready; cash orders weren't paid.
  const refund = !pay.online ? 0 : order.status === 'ready' ? Math.round(order.total / 2) : order.total;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        padded={false}
        header={<TopAppBar title={`Hủy đơn #${order.code}`} />}
        footer={
          <Footer>
            <Button label="Xác nhận hủy đơn" variant="destructive" loading={cancel.isPending} onPress={() => cancel.mutate(refund, { onSuccess: () => router.back() })} />
            <Button label="Giữ lại đơn hàng" variant="secondary" onPress={() => router.back()} />
          </Footer>
        }
      >
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Row gap={10} style={s.warn}>
            <TriangleAlert size={18} color={colors.accent500} style={{ marginTop: 1 }} />
            <Text variant="bodyS" style={{ flex: 1 }}>
              {!pay.online
                ? 'Đơn trả tiền mặt khi nhận nên bạn có thể hủy mà không mất phí.'
                : order.status === 'ready'
                ? 'Cửa hàng đã chuẩn bị xong túi nên bạn chỉ được hoàn 50% số tiền đã thanh toán.'
                : 'Bạn được hủy miễn phí khi cửa hàng chưa chuẩn bị xong túi. Sau khi túi sẵn sàng, bạn chỉ được hoàn 50%.'}
            </Text>
          </Row>

          <Text variant="h3">Vì sao bạn muốn hủy đơn?</Text>
          <View style={s.list}>
            {REASONS.map((r, i) => (
              <Pressable key={r} onPress={() => setReason(r)} style={[s.reason, i > 0 && s.sep]}>
                <Radio checked={reason === r} />
                <Text variant="bodyS" style={{ flex: 1 }}>
                  {r}
                </Text>
              </Pressable>
            ))}
          </View>

          <Input multiline placeholder="Chia sẻ thêm để cửa hàng phục vụ tốt hơn (không bắt buộc)" value={detail} onChangeText={setDetail} maxLength={300} />

          <View style={s.refund}>
            <Row between>
              <Text variant="bodyS" color={colors.textSecondary}>
                Số tiền hoàn lại
              </Text>
              <Text variant="h3" color={colors.primary500}>
                {money(refund)}
              </Text>
            </Row>
            <Text variant="caption" color={colors.primary700}>
              {pay.online ? `Hoàn về ${pay.label} trong 1–3 ngày làm việc` : 'Đơn trả tiền mặt khi nhận nên không phát sinh hoàn tiền'}
            </Text>
          </View>
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  warn: { padding: 14, borderRadius: radius.md, backgroundColor: colors.accent50, alignItems: 'flex-start' },
  list: { borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  sep: { borderTopWidth: 1, borderTopColor: colors.border },
  refund: { padding: 16, gap: 4, borderRadius: radius.md, backgroundColor: colors.primary50 },
});
