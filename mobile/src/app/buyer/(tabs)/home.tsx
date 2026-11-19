// B-13 Trang chủ
import React, { useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Bell, ChevronDown, Leaf, MapPin } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { AppNotification, Bag, Store } from '@/api/types';
import { useAuth } from '@/context/auth';
import { useLocation } from '@/context/location';
import { BagCard, SearchBar, StoreCard } from '@/components/cards';
import { Chip, IconButton, Loading, Row, Screen, SectionHeader, Text } from '@/components/ui';
import { colors, radius } from '@/theme';
import { CO2_PER_KG, HOME_CATEGORIES } from '@/utils/constants';
import { num } from '@/utils/format';

type ImpactSummary = { monthly: { month: string; kg: number }[] };

/** "Hoàng Phi Hùng" → "Phi Hùng" (Vietnamese given name is the last 1–2 words). */
function givenName(name?: string) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.length >= 3 ? parts.slice(-2).join(' ') : parts[parts.length - 1] ?? 'bạn';
}

export default function BuyerHome() {
  const { user, setUser } = useAuth();
  const { location } = useLocation();
  const [category, setCategory] = useState(HOME_CATEGORIES[0]);
  const cat = category === HOME_CATEGORIES[0] ? undefined : category;
  const geo = { lat: location.lat, lng: location.lng };

  const bags = useQuery({
    queryKey: ['bags', 'ending', cat, geo],
    queryFn: async () => (await api.get<Bag[]>('/bags', { params: { sort: 'ending', category: cat, ...geo } })).data,
    placeholderData: keepPreviousData,
  });
  const stores = useQuery({
    queryKey: ['stores', cat, geo],
    queryFn: async () => (await api.get<Store[]>('/stores', { params: { category: cat, ...geo } })).data,
    select: (list) => [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 3),
    placeholderData: keepPreviousData,
  });
  const impact = useQuery({
    queryKey: ['impact'],
    queryFn: async () => (await api.get<ImpactSummary>('/impact')).data,
  });
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<AppNotification[]>('/users/me/notifications')).data,
  });

  /** Sets one store's flag on the latest user, so out-of-order responses can't overwrite other stores. */
  const setFavorite = (storeId: string, on: boolean) =>
    setUser((u) => {
      if (!u) return u;
      const rest = u.favorites.filter((f) => f !== storeId);
      return { ...u, favorites: on ? [...rest, storeId] : rest };
    });
  // Stores with a request in flight; a second tap on the same store is ignored until it settles.
  const pendingFav = useRef(new Set<string>());
  const toggleFav = useMutation({
    // Send the wanted state (not "toggle"), so the request is idempotent on the server.
    mutationFn: async ({ storeId, favorite }: { storeId: string; favorite: boolean; was: boolean }) =>
      (await api.post<{ favorite: boolean }>(`/users/me/favorites/${storeId}`, { favorite })).data,
    onMutate: ({ storeId, favorite }) => setFavorite(storeId, favorite), // optimistic
    onSuccess: ({ favorite }, { storeId }) => setFavorite(storeId, favorite),
    onError: (e, { storeId, was }) => {
      setFavorite(storeId, was);
      Alert.alert('Không lưu được yêu thích', errorMessage(e));
    },
    onSettled: (_d, _e, { storeId }) => {
      pendingFav.current.delete(storeId);
    },
  });
  const onToggleFav = (storeId: string) => {
    if (pendingFav.current.has(storeId)) return;
    pendingFav.current.add(storeId);
    const was = !!user?.favorites.includes(storeId);
    toggleFav.mutate({ storeId, favorite: !was, was });
  };

  // Spinner only for a user pull, not for background refetches/invalidations.
  const [pulling, setPulling] = useState(false);
  const onPull = async () => {
    setPulling(true);
    try {
      await Promise.all([bags.refetch(), stores.refetch(), impact.refetch(), notifications.refetch()]);
    } finally {
      setPulling(false);
    }
  };

  const monthly = impact.data?.monthly ?? [];
  const kgMonth = monthly[monthly.length - 1]?.kg ?? 0;
  const unread = notifications.data?.some((n) => !n.read) ?? false;
  const openCategory = (name?: string) => router.push({ pathname: '/buyer/category', params: { name: name ?? cat ?? '' } });

  return (
    <Screen
      scroll
      edges={['top']}
      contentStyle={styles.body}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull}tintColor={colors.primary500} />}
    >
      {/* Header: location + notifications */}
      <Row gap={12}>
        <Pressable onPress={() => router.push('/(auth)/location')} style={{ flexShrink: 1, gap: 2 }}>
          <Text variant="caption" color={colors.textTertiary}>
            Vị trí của bạn
          </Text>
          <Row gap={4}>
            <MapPin size={18} color={colors.primary500} />
            <Text variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
              {location.label}
            </Text>
            <ChevronDown size={18} color={colors.text} />
          </Row>
        </Pressable>
        <View style={{ flex: 1 }} />
        <IconButton icon={Bell} badge={unread} bg={colors.surface} style={styles.bell} onPress={() => router.push('/buyer/notifications')} />
      </Row>

      <Text variant="h2">Hôm nay giải cứu món gì, {givenName(user?.name)}?</Text>

      <SearchBar onPress={() => router.push('/buyer/search')} />

      {/* Impact banner → B-43 */}
      <Pressable onPress={() => router.push('/buyer/impact')} style={({ pressed }) => [styles.banner, pressed && { opacity: 0.92 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" color={colors.onPrimary} style={styles.dim}>
            Tác động của bạn tháng này
          </Text>
          <Text variant="h3" color={colors.onPrimary}>
            {num(kgMonth)} kg đồ ăn đã cứu
          </Text>
          <Text variant="caption" color={colors.onPrimary} style={styles.dim}>
            ≈ {num(kgMonth * CO2_PER_KG, 0)} kg CO₂ được giảm · Xem chi tiết
          </Text>
        </View>
        <View style={styles.leaf}>
          <Leaf size={24} color={colors.primary500} />
        </View>
      </Pressable>

      {/* Category chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.rowContent}>
        {HOME_CATEGORIES.map((c) => (
          <Chip key={c} label={c} selected={c === category} onPress={() => setCategory(c)} />
        ))}
      </ScrollView>

      {/* Ending soon near you → B-20 */}
      <SectionHeader title="Sắp hết giờ gần bạn" onAction={() => openCategory()} />
      {bags.isLoading ? (
        <Loading style={styles.placeholder} />
      ) : bags.isError ? (
        <Text variant="bodyS" color={colors.error}>
          {errorMessage(bags.error)}
        </Text>
      ) : !bags.data?.length ? (
        <Text variant="bodyS" color={colors.textSecondary}>
          {`Chưa có túi nào${cat ? ` thuộc nhóm "${cat}"` : ''} quanh bạn lúc này.`}
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.bleed, styles.cardsRow, bags.isPlaceholderData && styles.stale]}
          contentContainerStyle={[styles.rowContent, styles.cards]}
        >
          {bags.data.slice(0, 10).map((b) => (
            <BagCard
              key={b._id}
              bag={b}
              favorite={!!b.store && user?.favorites.includes(b.store._id)}
              onPress={() => router.push({ pathname: '/buyer/bag/[id]', params: { id: b._id } })}
              onToggleFavorite={() => b.store && onToggleFav(b.store._id)}
            />
          ))}
        </ScrollView>
      )}

      {/* Featured stores → B-19 */}
      <SectionHeader title="Cửa hàng nổi bật" onAction={() => router.push('/buyer/map')} />
      {stores.isLoading ? (
        <Loading style={styles.placeholder} />
      ) : stores.isError ? (
        <Text variant="bodyS" color={colors.error}>
          {errorMessage(stores.error)}
        </Text>
      ) : (
        <View style={[{ gap: 12 }, stores.isPlaceholderData && styles.stale]}>
          {stores.data?.map((s) => (
            <StoreCard key={s._id} store={s} onPress={() => router.push({ pathname: '/buyer/store/[id]', params: { id: s._id } })} />
          ))}
          {!stores.data?.length && (
            <Text variant="bodyS" color={colors.textSecondary}>
              Chưa có cửa hàng phù hợp.
            </Text>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 8, paddingBottom: 16, gap: 20 },
  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.primary500 },
  dim: { opacity: 0.85 },
  leaf: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  rowContent: { paddingHorizontal: 20, gap: 8 },
  // Room for shadow.card (radius 12 + offset 4) inside the clipping ScrollView; equal negative margins keep the 20px section gap.
  cards: { gap: 12, paddingTop: 8, paddingBottom: 16 },
  cardsRow: { marginTop: -8, marginBottom: -16 },
  stale: { opacity: 0.5 },
  placeholder: { flex: 0, height: 120 },
});
