// B-41 Báo cáo vấn đề
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { MediaImage } from '@/components/cards';
import { OrderPending } from '@/components/orders';
import { PhotoPicker } from '@/components/photos';
import { Button, Chip, Footer, Input, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { dateVN, money, timeVN } from '@/utils/format';

const PROBLEMS = ['Túi ít hơn mô tả', 'Đồ ăn bị hỏng / hết hạn', 'Cửa hàng đã đóng cửa', 'Không nhận được túi', 'Khác'];

export default function ReportProblem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [reason, setReason] = useState<string>();
  const [detail, setDetail] = useState('');
  const [images, setImages] = useState<string[]>([]);

  const query = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });
  const order = query.data;
  const send = useMutation({
    mutationFn: () => api.post(`/orders/${id}/report`, { reason, detail: detail.trim() || undefined, images }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      Alert.alert('Đã gửi báo cáo', 'FoodSave sẽ phản hồi bạn trong vòng 24 giờ.');
    },
    onError: (e) => Alert.alert('Không gửi được báo cáo', errorMessage(e)),
  });

  if (!order) return <OrderPending title="Báo cáo vấn đề" query={query} />;
  const at = order.completedAt ?? order.createdAt;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        padded={false}
        header={<TopAppBar title="Báo cáo vấn đề" />}
        footer={
          <Footer>
            <Button label="Gửi báo cáo" disabled={!reason} loading={send.isPending} onPress={() => send.mutate(undefined, { onSuccess: () => router.back() })} />
          </Footer>
        }
      >
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Row gap={12} style={s.order}>
            <MediaImage uri={order.items?.[0]?.image ?? order.bag?.image} caption="Ảnh" style={s.thumb} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyMedium" numberOfLines={1}>
                {order.store.name} · #{order.code}
              </Text>
              <Text variant="caption" color={colors.textSecondary}>
                {order.completedAt ? 'Nhận lúc' : 'Đặt lúc'} {timeVN(at)}, {dateVN(at)} · {money(order.total)}
              </Text>
            </View>
          </Row>

          <Text variant="h3">Bạn gặp vấn đề gì?</Text>
          <View style={s.wrap}>
            {PROBLEMS.map((p) => (
              <Chip key={p} label={p} selected={reason === p} onPress={() => setReason(p)} />
            ))}
          </View>

          <Text variant="h3">Mô tả chi tiết</Text>
          <Input multiline placeholder="Mô tả vấn đề bạn gặp phải…" value={detail} onChangeText={setDetail} maxLength={2000} />

          <Text variant="h3">Hình ảnh minh chứng</Text>
          <PhotoPicker value={images} onChange={setImages} />
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  order: { padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  thumb: { width: 56, height: 56 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
