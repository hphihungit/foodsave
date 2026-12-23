// B-22 Yêu thích
import React, { useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, Heart } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Bag, Store, User } from '@/api/types';
import { useAuth } from '@/context/auth';
import { useLocation } from '@/context/location';
import { openBag } from '@/components/bagList';
import { BagRow, StoreCard } from '@/components/cards';
import { EmptyState, Loading, Row, Screen, SegmentTabs, Text, Toggle, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';

type Tab = 'stores' | 'bags';

export default function Favorites() {
  const { user, setUser } = useAuth();
  const { location } = useLocation();
  const [tab, setTab] = useState<Tab>('stores');
  const favIds = user?.favorites ?? [];
  const geo = { lat: location.lat, lng: location.lng };

  const stores = useQuery({
    queryKey: ['favorites', 'stores', geo],
    queryFn: async () => (await api.get<Store[]>('/users/me/favorites', { params: geo })).data,
  });
  const bags = useQuery({
    queryKey: ['favorites', 'bags', geo],
    queryFn: async () => (await api.get<Bag[]>('/bags', { params: geo })).data,
    select: (list) => list.filter((b) => favIds.includes(b.store?._id)),
  });

  const alertOn = user?.notificationSettings?.favoriteNewBags !== false;
  const setAlert = useMutation({
    mutationFn: async (on: boolean) =>
      (await api.patch<{ user: User }>('/users/me', { notificationSettings: { ...user?.notificationSettings, favoriteNewBags: on } })).data.user,
    onMutate: (on) => setUser((u) => (u ? { ...u, notificationSettings: { ...u.notificationSettings, favoriteNewBags: on } } : u)),
    onSuccess: (u) => setUser(u),
    onError: (e, on) => {
      setUser((u) => (u ? { ...u, notificationSettings: { ...u.notificationSettings, favoriteNewBags: !on } } : u));
      Alert.alert('Không lưu được cài đặt', errorMessage(e));
    },
  });

  // Only stores still in the user's list (an unfavorite elsewhere updates instantly).
  const storeList = (stores.data ?? []).filter((st) => favIds.includes(st._id));
  const active = tab === 'stores' ? stores : bags;
  const empty = (
    <EmptyState
      icon={Heart}
      title={tab === 'stores' ? 'Chưa có cửa hàng yêu thích' : 'Chưa có túi nào'}
      message={tab === 'stores' ? 'Nhấn ♡ ở cửa hàng hoặc túi bất ngờ để lưu lại đây.' : 'Cửa hàng yêu thích của bạn chưa đăng túi hôm nay.'}
    />
  );

  return (
    <Screen padded={false} edges={['top']} header={<TopAppBar title="Yêu thích" />}>
      <SegmentTabs
        style={s.tabs}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'stores', label: `Cửa hàng (${storeList.length})` },
          { key: 'bags', label: `Túi bất ngờ (${bags.data?.length ?? 0})` },
        ]}
      />
      {active.isLoading ? (
        <Loading />
      ) : active.isError && !active.data ? (
        <Text color={colors.error} style={{ padding: 20 }}>
          {errorMessage(active.error)}
        </Text>
      ) : tab === 'stores' ? (
        <FlatList
          data={storeList}
          keyExtractor={(st) => st._id}
          contentContainerStyle={s.list}
          ItemSeparatorComponent={Gap}
          ListHeaderComponent={
            <Row gap={12} style={s.alert}>
              <Bell size={22} color={colors.primary500} />
              <Text variant="bodySMedium" color={colors.primary700} style={{ flex: 1 }}>
                Báo cho tôi khi cửa hàng yêu thích đăng túi mới
              </Text>
              <Toggle value={alertOn} onChange={(v) => setAlert.mutate(v)} />
            </Row>
          }
          renderItem={({ item }) => <StoreCard store={item} onPress={() => router.push({ pathname: '/buyer/store/[id]', params: { id: item._id } })} />}
          ListEmptyComponent={empty}
        />
      ) : (
        <FlatList
          data={bags.data}
          keyExtractor={(b) => b._id}
          contentContainerStyle={s.list}
          ItemSeparatorComponent={Gap}
          renderItem={({ item }) => <BagRow bag={item} onPress={() => openBag(item._id)} />}
          ListEmptyComponent={empty}
        />
      )}
    </Screen>
  );
}

const Gap = () => <View style={{ height: 12 }} />;

const s = StyleSheet.create({
  tabs: { marginHorizontal: 20 },
  list: { padding: 20 },
  alert: { padding: 14, marginBottom: 16, borderRadius: radius.md, backgroundColor: colors.primary50 },
});
