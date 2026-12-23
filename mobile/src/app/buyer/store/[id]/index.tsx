// B-19 Chi tiết cửa hàng
import React, { useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Clock, Leaf, MapPin, PackageOpen, Phone, Star } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Review, StoreDetail } from '@/api/types';
import { useLocation } from '@/context/location';
import { useFavorite } from '@/hooks/useFavorite';
import { openBag } from '@/components/bagList';
import { BagRow, MediaImage } from '@/components/cards';
import { CoverHeader, InfoPill } from '@/components/detail';
import { RatingSummary, ReviewCard } from '@/components/reviews';
import { Button, EmptyState, LinkText, Loading, Row, Screen, SegmentTabs, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { CO2_PER_KG } from '@/utils/constants';
import { km, num } from '@/utils/format';
import { openState } from '@/utils/hours';
import { callPhone } from '@/utils/nav';
import { openDirections } from '@/utils/maps';
import { useClock } from '@/hooks/useClock';

type Tab = 'bags' | 'reviews' | 'info';
type ReviewsResponse = { reviews: Review[]; distribution: { star: number; count: number }[] };
const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_NAMES: Record<string, string> = { T2: 'Thứ 2', T3: 'Thứ 3', T4: 'Thứ 4', T5: 'Thứ 5', T6: 'Thứ 6', T7: 'Thứ 7', CN: 'Chủ nhật' };

/** 3100 kg → "3,1 tấn"; 12.5 → "12,5 kg". */
const weight = (kg: number) => (kg >= 1000 ? `${num(kg / 1000)} tấn` : `${num(kg)} kg`);

export default function StoreScreen() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { location } = useLocation();
  const fav = useFavorite();
  const [tab, setTab] = useState<Tab>('bags');

  const { data: store, isLoading, error } = useQuery({
    queryKey: ['store', id, location.lat, location.lng],
    queryFn: async () => (await api.get<StoreDetail>(`/stores/${id}`, { params: { lat: location.lat, lng: location.lng } })).data,
  });
  const reviews = useQuery({
    queryKey: ['store', id, 'reviews'],
    queryFn: async () => (await api.get<ReviewsResponse>(`/stores/${id}/reviews`)).data,
    enabled: tab === 'reviews',
  });

  if (isLoading) return <Loading />;
  if (!store) {
    return (
      <Screen header={<TopAppBar title="Cửa hàng" />}>
        <Text color={colors.error}>{errorMessage(error)}</Text>
      </Screen>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
      <CoverHeader
        uri={store.cover}
        caption={`Ảnh: mặt tiền ${store.name}`}
        height={160}
        favorite={fav.isFavorite(store._id)}
        onFavorite={() => fav.toggle(store._id)}
        onShare={() => Share.share({ message: `Cùng giải cứu đồ ăn tại ${store.name} (${store.address}) trên FoodSave!` }).catch(() => {})}
      />

      <View style={s.body}>
        <Row gap={12}>
          <MediaImage uri={store.logo} caption="Logo" style={s.logo} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h2" numberOfLines={2}>
              {store.name}
            </Text>
            {!!store.category && (
              <Text variant="bodyS" color={colors.textSecondary}>
                {store.category}
              </Text>
            )}
          </View>
        </Row>

        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <InfoPill icon={Star} iconColor={colors.accent500} fill label={store.rating ? `${num(store.rating)} (${store.reviewCount ?? 0})` : 'Mới'} />
          {store.distance !== undefined && <InfoPill icon={MapPin} label={km(store.distance)} />}
          <InfoPill icon={Clock} iconColor={openState(store).open ? colors.primary500 : colors.textSecondary} label={openState(store).label} />
        </Row>

        <Row gap={8} style={{ alignItems: 'flex-start' }}>
          <MapPin size={18} color={colors.textSecondary} style={{ marginTop: 1 }} />
          <Text variant="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>
            {store.address}
          </Text>
          <LinkText onPress={() => openDirections(store.location?.lat, store.location?.lng, store.name)}>Chỉ đường</LinkText>
        </Row>

        {store.savedBags > 0 && (
          <Row gap={12} style={s.impact}>
            <View style={s.leaf}>
              <Leaf size={20} color={colors.primary500} />
            </View>
            <Text variant="bodySMedium" color={colors.primary700} style={{ flex: 1 }}>
              Cửa hàng đã cứu {num(store.savedBags, 0)} túi đồ ăn, giảm khoảng {weight(store.savedKg * CO2_PER_KG)} CO₂
            </Text>
          </Row>
        )}

        <SegmentTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'bags', label: 'Túi bất ngờ' },
            { key: 'reviews', label: 'Đánh giá' },
            { key: 'info', label: 'Thông tin' },
          ]}
        />

        {tab === 'bags' &&
          (store.bags.length ? (
            store.bags.map((b) => <BagRow key={b._id} bag={b} store={store} onPress={() => openBag(b._id)} />)
          ) : (
            <EmptyState icon={PackageOpen} title="Hôm nay chưa có túi" message="Hãy thêm cửa hàng vào yêu thích để được báo khi có túi mới." />
          ))}

        {tab === 'reviews' &&
          (reviews.isLoading ? (
            <Loading style={{ flex: 0, height: 160 }} />
          ) : reviews.isError && !reviews.data ? (
            <Text variant="bodyS" color={colors.error}>
              {errorMessage(reviews.error)}
            </Text>
          ) : (
            <>
              <RatingSummary rating={store.rating ?? 0} count={reviews.data?.reviews.length ?? 0} distribution={reviews.data?.distribution ?? []} />
              {reviews.data?.reviews.slice(0, 3).map((r) => <ReviewCard key={r._id} review={r} />)}
              {(reviews.data?.reviews.length ?? 0) > 3 && (
                <Button label="Xem tất cả đánh giá" variant="secondary" onPress={() => router.push({ pathname: '/buyer/store/[id]/reviews', params: { id: store._id } })} />
              )}
              {!reviews.data?.reviews.length && <Text color={colors.textSecondary}>Chưa có đánh giá nào.</Text>}
            </>
          ))}

        {tab === 'info' && (
          <View style={{ gap: 16 }}>
            {!!store.description && <Text variant="bodyS">{store.description}</Text>}
            {!!store.phone && (
              <Row gap={8}>
                <Phone size={18} color={colors.textSecondary} />
                <LinkText variant="bodyS" onPress={() => callPhone(store.phone)}>
                  {store.phone}
                </LinkText>
              </Row>
            )}
            <View style={s.hours}>
              <Text variant="bodyMedium">Giờ mở cửa</Text>
              {DAYS.map((d) => {
                const h = store.openingHours?.[d];
                return (
                  <Row key={d} between>
                    <Text variant="bodyS" color={colors.textSecondary}>
                      {DAY_NAMES[d]}
                    </Text>
                    <Text variant="bodySMedium">{h?.open === false || !h ? 'Nghỉ' : `${h.from} – ${h.to}`}</Text>
                  </Row>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  logo: { width: 64, height: 64 },
  impact: { padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50 },
  leaf: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  hours: { padding: 16, gap: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
