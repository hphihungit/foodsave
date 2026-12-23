// B-14 Bản đồ
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { LocateFixed } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Bag, Store } from '@/api/types';
import { useLocation } from '@/context/location';
import { useClock } from '@/hooks/useClock';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { openState } from '@/utils/hours';
import { openBag } from '@/components/bagList';
import { BagRow, SearchBar, StoreCard } from '@/components/cards';
import { UserDot } from '@/components/detail';
import { Chip, IconButton, LinkText, Text } from '@/components/ui';
import { colors, radius, shadow } from '@/theme';

type QuickFilter = 'open' | 'stock' | 'cheap';
const QUICK: { key: QuickFilter; label: string }[] = [
  { key: 'open', label: 'Đang mở cửa' },
  { key: 'stock', label: 'Còn túi' },
  { key: 'cheap', label: 'Dưới 50k' },
];
const DELTA = { latitudeDelta: 0.04, longitudeDelta: 0.04 };
const priceTag = (n?: number) => (n ? `${Math.round(n / 1000)}k` : 'Hết');

export default function MapTab() {
  useClock();
  const insets = useSafeAreaInsets();
  const { location } = useLocation();
  const map = useRef<MapView>(null);
  const [quick, setQuick] = useState<QuickFilter[]>([]);
  const [selected, setSelected] = useState<string>();

  const stores = useQuery({
    queryKey: ['stores', 'map', location.lat, location.lng],
    queryFn: async () => (await api.get<Store[]>('/stores', { params: { lat: location.lat, lng: location.lng } })).data,
  });
  useFocusRefresh('stores', 'bags');
  const visible = (stores.data ?? []).filter(
    (s) =>
      s.location?.lat &&
      (!quick.includes('open') || openState(s).open) &&
      (!quick.includes('stock') || (s.bagsLeft ?? 0) > 0) &&
      (!quick.includes('cheap') || (s.minPrice !== undefined && s.minPrice < 50000)),
  );
  const store = visible.find((s) => s._id === selected);

  // Cheapest active bag of the selected store for the bottom card.
  const bag = useQuery({
    queryKey: ['bags', 'store', selected, location.lat, location.lng],
    queryFn: async () => (await api.get<Bag[]>('/bags', { params: { store: selected, sort: 'cheap', lat: location.lat, lng: location.lng } })).data[0] ?? null,
    enabled: !!store && (store.bagsLeft ?? 0) > 0,
  });

  const toggle = (k: QuickFilter) => setQuick((q) => (q.includes(k) ? q.filter((x) => x !== k) : [...q, k]));
  const recenter = () => map.current?.animateToRegion({ latitude: location.lat, longitude: location.lng, ...DELTA }, 400);
  // The tab stays mounted, so follow a location changed on another screen.
  useEffect(() => {
    map.current?.animateToRegion({ latitude: location.lat, longitude: location.lng, ...DELTA }, 400);
  }, [location.lat, location.lng]);

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: location.lat, longitude: location.lng, ...DELTA }}
        onPress={(e) => e.nativeEvent.action !== 'marker-press' && setSelected(undefined)}
        showsPointsOfInterest={false}
        toolbarEnabled={false}
      >
        <Marker coordinate={{ latitude: location.lat, longitude: location.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <UserDot />
        </Marker>
        {visible.map((st) => {
          const on = st._id === selected;
          const empty = !st.bagsLeft;
          return (
            <Marker
              // Re-key when the pin's look changes so the custom view re-renders with tracksViewChanges off.
              key={`${st._id}-${on}-${st.minPrice}-${empty}`}
              coordinate={{ latitude: st.location!.lat, longitude: st.location!.lng }}
              onPress={() => setSelected(st._id)}
              tracksViewChanges={false}
              anchor={{ x: 0.5, y: 1 }}
            >
              <View style={[s.pin, on && s.pinOn, empty && s.pinEmpty]}>
                <Text variant="captionMedium" color={on ? colors.onPrimary : empty ? colors.textTertiary : colors.primary500}>
                  {priceTag(st.minPrice)}
                </Text>
              </View>
            </Marker>
          );
        })}
      </MapView>

      <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <SearchBar placeholder="Tìm quanh đây..." onPress={() => router.push('/buyer/search')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
          {QUICK.map((q) => (
            <Chip key={q.key} label={q.label} selected={quick.includes(q.key)} onPress={() => toggle(q.key)} style={!quick.includes(q.key) && shadow.card} />
          ))}
        </ScrollView>
      </View>

      <View style={s.bottom} pointerEvents="box-none">
        <IconButton icon={LocateFixed} bg={colors.surface} style={s.locate} color={colors.primary500} onPress={recenter} />
        {!!stores.error && !stores.data && (
          <View style={s.error}>
            <Text variant="bodyS" color={colors.error}>
              {errorMessage(stores.error)}
            </Text>
            <LinkText onPress={() => stores.refetch()}>Thử lại</LinkText>
          </View>
        )}
        {store &&
          (bag.data ? (
            <BagRow bag={bag.data} onPress={() => openBag(bag.data!._id)} />
          ) : (
            <StoreCard store={store} onPress={() => router.push({ pathname: '/buyer/store/[id]', params: { id: store._id } })} />
          ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  error: { padding: 16, gap: 8, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 20, gap: 12 },
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 16, gap: 12 },
  locate: { alignSelf: 'flex-end', width: 48, height: 48, borderRadius: 24, ...shadow.card },
  pin: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary500,
  },
  pinOn: { backgroundColor: colors.primary500 },
  pinEmpty: { borderColor: colors.border },
});
