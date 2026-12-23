// B-38 Chỉ đường (route preview; real turn-by-turn opens in Apple Maps)
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MapPin, Phone } from 'lucide-react-native';
import { api } from '@/api/client';
import { UserDot } from '@/components/detail';
import { OrderPending } from '@/components/orders';
import type { Order } from '@/api/types';
import { useLocation } from '@/context/location';
import { Button, Chip, IconButton, Row, Text } from '@/components/ui';
import { colors, radius, shadow } from '@/theme';
import { num, timeVN } from '@/utils/format';
import { callPhone } from '@/utils/nav';
import { distanceKm, openDirections, travelEstimate, TravelMode } from '@/utils/maps';
import { useClock } from '@/hooks/useClock';

const MODES: { key: TravelMode; label: string; verb: string }[] = [
  { key: 'walk', label: 'Đi bộ', verb: 'Đi bộ' },
  { key: 'bike', label: 'Xe máy', verb: 'Xe máy' },
  { key: 'car', label: 'Ô tô', verb: 'Ô tô' },
];

export default function Directions() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { location } = useLocation();
  const [mode, setMode] = useState<TravelMode>('walk');
  const query = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });

  const order = query.data;
  const dest = order?.store.location;
  if (!order || !dest?.lat) return <OrderPending title="Chỉ đường" query={query} message={order ? 'Cửa hàng chưa cập nhật vị trí trên bản đồ.' : undefined} />;

  const me = { latitude: location.lat, longitude: location.lng };
  const shop = { latitude: dest.lat, longitude: dest.lng };
  const est = travelEstimate(distanceKm(location, dest), mode);
  const arrive = new Date(Date.now() + est.minutes * 60000).toISOString();
  const dist = est.km < 1 ? `${Math.round(est.km * 100) * 10} m` : `${num(est.km)} km`;
  const region = {
    latitude: (me.latitude + shop.latitude) / 2,
    longitude: (me.longitude + shop.longitude) / 2,
    latitudeDelta: Math.abs(me.latitude - shop.latitude) * 2.2 + 0.006,
    longitudeDelta: Math.abs(me.longitude - shop.longitude) * 2.2 + 0.006,
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView style={StyleSheet.absoluteFill} initialRegion={region} showsPointsOfInterest={false}>
        <Polyline coordinates={[me, shop]} strokeColor={colors.primary500} strokeWidth={5} />
        <Marker coordinate={me} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <UserDot />
        </Marker>
        <Marker coordinate={shop} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
          <View style={s.pin}>
            <MapPin size={18} color={colors.onPrimary} />
          </View>
        </Marker>
      </MapView>

      <Row gap={10} style={[s.top, { top: insets.top + 8 }]}>
        <IconButton icon={ArrowLeft} bg={colors.surface} style={s.round} onPress={() => router.back()} />
        <Row gap={6} style={s.dest}>
          <MapPin size={16} color={colors.primary500} />
          <Text variant="bodySMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
            Đến {order.store.name}
          </Text>
        </Row>
      </Row>

      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Row between>
          <View style={{ flex: 1 }}>
            <Text variant="h2">
              {est.minutes} phút · {dist}
            </Text>
            <Text variant="bodyS" color={colors.textSecondary}>
              {MODES.find((m) => m.key === mode)?.verb} · Đến nơi lúc {timeVN(arrive)} (ước tính)
            </Text>
          </View>
          {!!order.store.phone && (
            <IconButton
              icon={Phone}
              size={20}
              color={colors.primary500}
              bg={colors.primary50}
              style={s.call}
              onPress={() => callPhone(order.store.phone)}
            />
          )}
        </Row>
        <Row gap={8}>
          {MODES.map((m) => (
            <Chip key={m.key} label={m.label} selected={m.key === mode} onPress={() => setMode(m.key)} />
          ))}
        </Row>
        <Button label="Bắt đầu chỉ đường" onPress={() => openDirections(dest.lat, dest.lng, order.store.name, mode)} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 20, right: 20 },
  round: { width: 44, height: 44, borderRadius: 22, ...shadow.card },
  dest: { flexShrink: 1, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.card },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, gap: 14, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, ...shadow.card },
  call: { width: 44, height: 44, borderRadius: 22 },
  pin: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary500, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.surface },
});
