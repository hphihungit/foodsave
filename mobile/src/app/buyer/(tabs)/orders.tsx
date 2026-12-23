// B-35 Danh sách đơn hàng
import React, { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Clock, ShoppingBag } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { usePull } from '@/hooks/usePull';
import { OrderCard } from '@/components/orders';
import { Button, EmptyState, LinkText, Loading, Row, Screen, SegmentTabs, Text } from '@/components/ui';
import { colors, radius } from '@/theme';
import { isUpcoming } from '@/utils/orders';

type Tab = 'upcoming' | 'done' | 'cancelled';
const openOrder = (id: string, screen?: 'qr' | 'review') =>
  router.push(screen ? { pathname: `/buyer/order/[id]/${screen}`, params: { id } } : { pathname: '/buyer/order/[id]', params: { id } });

export default function OrdersTab() {
  const [tab, setTab] = useState<Tab>('upcoming');
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => (await api.get<Order[]>('/orders')).data,
  });

  useFocusRefresh('orders');
  const pull = usePull(refetch);

  const groups: Record<Tab, Order[]> = {
    upcoming: (data ?? []).filter(isUpcoming),
    done: (data ?? []).filter((o) => o.status === 'completed'),
    cancelled: (data ?? []).filter((o) => o.status === 'cancelled'),
  };
  const list = groups[tab];

  const action = (o: Order) => {
    if (isUpcoming(o)) return { label: 'Xem mã QR', go: () => openOrder(o._id, 'qr') };
    if (o.status === 'completed' && !o.reviewed) return { label: 'Đánh giá', go: () => openOrder(o._id, 'review') };
    return undefined;
  };

  return (
    <Screen edges={['top']} padded={false}>
      <Text variant="h1" style={s.title}>
        Đơn hàng của tôi
      </Text>
      <SegmentTabs
        style={s.tabs}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'upcoming', label: `Sắp nhận${groups.upcoming.length ? ` (${groups.upcoming.length})` : ''}` },
          { key: 'done', label: 'Đã nhận' },
          { key: 'cancelled', label: 'Đã hủy' },
        ]}
      />
      {isLoading ? (
        <Loading />
      ) : error && !data ? (
        <View style={{ padding: 20, gap: 12 }}>
          <Text color={colors.error}>{errorMessage(error)}</Text>
          <LinkText onPress={() => refetch()}>Thử lại</LinkText>
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(o) => o._id}
          contentContainerStyle={s.list}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          refreshControl={<RefreshControl {...pull} tintColor={colors.primary500} />}
          renderItem={({ item }) => {
            const a = action(item);
            return <OrderCard order={item} onPress={() => openOrder(item._id)} action={a?.label} onAction={a?.go} />;
          }}
          ListFooterComponent={
            tab === 'upcoming' && list.length ? (
              <Row gap={12} style={s.tip}>
                <Clock size={20} color={colors.primary500} />
                <Text variant="bodyS" color={colors.primary700} style={{ flex: 1 }}>
                  Nhớ đến đúng khung giờ. Cửa hàng giữ túi tối đa 30 phút sau giờ đã chọn.
                </Text>
              </Row>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              icon={ShoppingBag}
              title={tab === 'upcoming' ? 'Chưa có đơn sắp nhận' : tab === 'done' ? 'Chưa có đơn đã nhận' : 'Không có đơn bị hủy'}
              message={tab === 'upcoming' ? 'Đặt một túi bất ngờ để cùng giải cứu đồ ăn nhé!' : undefined}
            >
              {tab === 'upcoming' && <Button label="Khám phá túi bất ngờ" full={false} onPress={() => router.navigate('/buyer/home')} style={{ marginTop: 8 }} />}
            </EmptyState>
          }
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  title: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  tabs: { marginHorizontal: 20 },
  list: { padding: 20, flexGrow: 1 },
  tip: { marginTop: 16, padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50 },
});
