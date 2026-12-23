// Order card + status badge (B-35, B-36)
import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Clock } from 'lucide-react-native';
import { errorMessage, imageUrl } from '@/api/client';
import type { Order, OrderStatus } from '@/api/types';
import { colors, radius, shadow } from '@/theme';
import { money } from '@/utils/format';
import { orderLines, slotLabel } from '@/utils/orders';
import { MediaImage } from './cards';
import { Button, Loading, Row, Screen, Text, TopAppBar } from './ui';
import { useClock } from '@/hooks/useClock';

/** Shown by the order sub-screens (B-38…B-41) until the order is loaded: spinner, or the error with a way back and a retry. */
export function OrderPending({ title, query, message }: { title: string; query: { error: unknown; isFetching: boolean; refetch: () => unknown }; message?: string }) {
  if (!query.error && !message) return <Loading />;
  return (
    <Screen header={<TopAppBar title={title} />} contentStyle={{ gap: 16 }}>
      <Text color={colors.error}>{message ?? errorMessage(query.error)}</Text>
      <Button label="Thử lại" variant="secondary" loading={query.isFetching} onPress={() => query.refetch()} />
    </Screen>
  );
}

const STATUS: Record<OrderStatus, { label: string; fg: string; bg: string }> = {
  pending: { label: 'Đang chuẩn bị', fg: colors.warning, bg: colors.warningBg },
  ready: { label: 'Sẵn sàng nhận', fg: colors.primary700, bg: colors.primary50 },
  completed: { label: 'Đã nhận', fg: colors.textSecondary, bg: colors.bg },
  cancelled: { label: 'Đã hủy', fg: colors.error, bg: colors.errorBg },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const st = STATUS[status];
  return (
    <View style={[s.badge, { backgroundColor: st.bg }]}>
      <Text variant="captionMedium" color={st.fg}>
        {st.label}
      </Text>
    </View>
  );
}

export function OrderCard({ order, onPress, action, onAction }: { order: Order; onPress?: () => void; action?: string; onAction?: () => void }) {
  useClock();
  const lines = orderLines(order);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { opacity: 0.92 }]}>
      <Row between>
        <Row gap={8} style={{ flexShrink: 1 }}>
          {order.store?.logo ? <Image source={{ uri: imageUrl(order.store.logo) }} style={s.logo} /> : <View style={s.logo} />}
          <Text variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
            {order.store?.name}
          </Text>
        </Row>
        <StatusBadge status={order.status} />
      </Row>
      <View style={s.divider} />
      <Row gap={12}>
        <MediaImage uri={lines[0]?.image} caption={`Ảnh: ${(order.bag?.category ?? 'túi').toLowerCase()}`} style={s.thumb} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyMedium" numberOfLines={1}>
            {order.qty} túi bất ngờ · #{order.code}
          </Text>
          <Row gap={4}>
            <Clock size={14} color={colors.textSecondary} />
            <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {slotLabel(order)}
            </Text>
          </Row>
        </View>
      </Row>
      <Row between>
        <View>
          <Text variant="caption" color={colors.textSecondary}>
            Tổng tiền
          </Text>
          <Text variant="h3">{money(order.total)}</Text>
        </View>
        {action && <Button label={action} size="S" full={false} onPress={onAction} />}
      </Row>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  logo: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.primary50 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  divider: { height: 1, backgroundColor: colors.border },
  thumb: { width: 64, height: 64 },
});
