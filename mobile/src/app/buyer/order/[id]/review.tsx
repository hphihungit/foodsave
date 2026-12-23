// B-40 Đánh giá đơn hàng
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { useAuth } from '@/context/auth';
import { MediaImage } from '@/components/cards';
import { OrderPending } from '@/components/orders';
import { PhotoPicker } from '@/components/photos';
import { Button, Checkbox, Chip, Footer, Input, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors } from '@/theme';
import { dateVN, timeVN } from '@/utils/format';

const LABELS = ['', 'Tệ', 'Chưa tốt', 'Bình thường', 'Rất tốt!', 'Tuyệt vời!'];
const TAGS = ['Đồ ăn ngon', 'Giá hời', 'Nhiều phần', 'Nhân viên thân thiện', 'Đóng gói cẩn thận'];

export default function ReviewOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { refresh } = useAuth();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [anonymous, setAnonymous] = useState(false);

  const query = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });
  const order = query.data;
  const send = useMutation({
    mutationFn: () => api.post(`/orders/${id}/review`, { rating, tags, comment: comment.trim() || undefined, images, anonymous }),
    onSuccess: () => {
      for (const key of ['orders', 'order', 'store', 'stores', 'bag', 'bags']) qc.invalidateQueries({ queryKey: [key] });
      refresh().catch(() => {});
      Alert.alert('Cảm ơn bạn đã đánh giá!', 'Bạn được cộng 5 điểm thưởng.');
    },
    onError: (e) => Alert.alert('Không gửi được đánh giá', errorMessage(e)),
  });

  if (!order) return <OrderPending title="Đánh giá đơn hàng" query={query} />;
  const when = order.completedAt ? `${timeVN(order.completedAt)} ${dateVN(order.completedAt)}` : '';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        padded={false}
        header={<TopAppBar title="Đánh giá đơn hàng" />}
        footer={
          <Footer>
            <Button label="Gửi đánh giá" disabled={!rating || order.reviewed} loading={send.isPending} onPress={() => send.mutate(undefined, { onSuccess: () => router.back() })} />
          </Footer>
        }
      >
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 6 }}>
            <MediaImage uri={order.store.logo} caption="Logo" style={s.logo} />
            <Text variant="h3" center>
              {order.store.name}
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              Đơn #{order.code}
              {when ? ` · Nhận lúc ${when}` : ''}
            </Text>
          </View>
          {order.reviewed && (
            <Text variant="bodyS" color={colors.primary500} center>
              Bạn đã đánh giá đơn này rồi.
            </Text>
          )}

          <Text variant="bodyMedium" center>
            Bạn thấy túi bất ngờ thế nào?
          </Text>
          <Row gap={12} style={{ justifyContent: 'center' }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable key={i} onPress={() => setRating(i)} hitSlop={4}>
                <Star size={40} color={i <= rating ? colors.accent500 : colors.border} fill={i <= rating ? colors.accent500 : colors.border} />
              </Pressable>
            ))}
          </Row>
          <Text variant="bodySMedium" color={colors.primary500} center style={{ minHeight: 20 }}>
            {LABELS[rating]}
          </Text>

          <View style={s.wrap}>
            {TAGS.map((t) => (
              <Chip key={t} label={t} selected={tags.includes(t)} onPress={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])} />
            ))}
          </View>

          <Input multiline placeholder="Chia sẻ cảm nhận của bạn về túi bất ngờ…" value={comment} onChangeText={setComment} maxLength={1000} />
          <PhotoPicker value={images} onChange={setImages} />
          <Pressable onPress={() => setAnonymous(!anonymous)} style={s.check}>
            <Checkbox checked={anonymous} onPress={() => setAnonymous(!anonymous)} />
            <Text variant="bodyS">Đánh giá ẩn danh</Text>
          </Pressable>
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  logo: { width: 64, height: 64, borderRadius: 32 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
