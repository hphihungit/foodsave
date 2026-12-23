// B-20 Chi tiết túi bất ngờ
import React from 'react';
import { Alert, Image, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Clock, Info, MapPin, Star } from 'lucide-react-native';
import { api, errorMessage, imageUrl } from '@/api/client';
import type { Bag } from '@/api/types';
import { useCart } from '@/context/cart';
import { useLocation } from '@/context/location';
import { useFavorite } from '@/hooks/useFavorite';
import { CoverHeader, InfoPill, MiniMap } from '@/components/detail';
import { Button, LinkText, Loading, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { km, money, num } from '@/utils/format';
import { pickupDayOf } from '@/utils/pickup';
import { openDirections } from '@/utils/maps';
import { useClock } from '@/hooks/useClock';

export default function BagDetail() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { location } = useLocation();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const fav = useFavorite();

  const { data: bag, isLoading, error } = useQuery({
    queryKey: ['bag', id, location.lat, location.lng],
    queryFn: async () => (await api.get<Bag>(`/bags/${id}`, { params: { lat: location.lat, lng: location.lng } })).data,
  });

  if (isLoading) return <Loading />;
  if (!bag) {
    return (
      <Screen header={<TopAppBar title="Túi bất ngờ" />}>
        <Text color={colors.error}>{errorMessage(error)}</Text>
      </Screen>
    );
  }

  const store = bag.store;
  const soldOut = bag.status !== 'active' || bag.quantity <= 0;
  const openStore = () => router.push({ pathname: '/buyer/store/[id]', params: { id: store._id } });

  const goToCart = () => {
    cart.add(bag);
    router.push('/buyer/cart');
  };
  const order = () => {
    const other = cart.items[0]?.bag.store;
    if (other && other._id !== store._id) {
      // One store per cart (like most food apps): ask before dropping the other store's bags.
      Alert.alert('Đổi cửa hàng?', `Giỏ hàng đang có túi của ${other.name}. Đặt túi này sẽ xóa các túi đó.`, [
        { text: 'Giữ giỏ hàng', style: 'cancel' },
        { text: 'Đặt túi này', style: 'destructive', onPress: goToCart },
      ]);
    } else goToCart();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <CoverHeader
          uri={bag.image}
          caption={`Ảnh: ${bag.title.toLowerCase()}`}
          favorite={fav.isFavorite(store._id)}
          onFavorite={() => fav.toggle(store._id)}
          onShare={() => Share.share({ message: `${bag.title} tại ${store.name} chỉ ${money(bag.price)} trên FoodSave!` }).catch(() => {})}
        >
          <View style={[s.stock, soldOut && { backgroundColor: colors.textTertiary }]}>
            <Text variant="captionMedium" color={colors.onPrimary}>
              {soldOut ? 'Đã hết túi' : `Còn ${bag.quantity} túi${bag.quantity <= 3 ? ' · Sắp hết' : ''}`}
            </Text>
          </View>
        </CoverHeader>

        <View style={s.body}>
          <Row between>
            <Pressable onPress={openStore} style={s.store}>
              {store.logo ? <Image source={{ uri: imageUrl(store.logo) }} style={s.logo} /> : <View style={s.logo} />}
              <Text variant="bodySMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
                {store.name}
              </Text>
            </Pressable>
            <InfoPill icon={Star} iconColor={colors.accent500} fill label={[store.rating ? num(store.rating) : 'Mới', km(bag.distance)].filter(Boolean).join(' · ')} />
          </Row>

          <Text variant="h1">{bag.title}</Text>

          <Row gap={12} style={s.pickup}>
            <View style={s.clock}>
              <Clock size={22} color={colors.primary500} />
            </View>
            <View>
              <Text variant="caption" color={colors.textSecondary}>
                Nhận {pickupDayOf(bag) === 'tomorrow' ? 'ngày mai' : 'hôm nay'}
              </Text>
              <Text variant="h3">{[bag.pickupStart, bag.pickupEnd].filter(Boolean).join(' – ')}</Text>
            </View>
          </Row>

          <View style={{ gap: 8 }}>
            <Text variant="h3">Trong túi có gì?</Text>
            <Text variant="bodyS" color={colors.textSecondary}>
              {bag.description || 'Túi bất ngờ gồm đồ ăn còn ngon trong ngày. Món cụ thể thay đổi theo từng ngày, đó chính là điều bất ngờ!'}
            </Text>
            {!!bag.contents?.length && (
              <Row gap={6} style={{ alignItems: 'flex-start' }}>
                <Info size={14} color={colors.textSecondary} style={{ marginTop: 2 }} />
                <Text variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                  Thường có: {bag.contents.join(', ')}
                </Text>
              </Row>
            )}
          </View>

          <View style={{ gap: 12 }}>
            <Text variant="h3">Địa điểm nhận</Text>
            <MiniMap location={store.location} title={store.name} />
            <Row gap={8} style={{ alignItems: 'flex-start' }}>
              <MapPin size={18} color={colors.textSecondary} style={{ marginTop: 1 }} />
              <Text variant="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>
                {store.address}
              </Text>
              <LinkText onPress={() => openDirections(store.location?.lat, store.location?.lng, store.name)}>Chỉ đường</LinkText>
            </Row>
          </View>
        </View>
      </ScrollView>

      <Row gap={16} style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View>
          {!!bag.originalPrice && (
            <Text variant="caption" color={colors.textTertiary} style={{ textDecorationLine: 'line-through' }}>
              {money(bag.originalPrice)}
            </Text>
          )}
          <Text variant="h2" color={colors.primary500}>
            {money(bag.price)}
          </Text>
        </View>
        <Button label={soldOut ? 'Đã hết túi' : 'Đặt túi này'} disabled={soldOut} onPress={order} style={{ flex: 1 }} full={false} />
      </Row>
    </View>
  );
}

const s = StyleSheet.create({
  stock: { position: 'absolute', left: 20, bottom: 16, paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.accent500 },
  body: { padding: 20, gap: 20 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  logo: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.primary50 },
  pickup: { padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50, borderWidth: 1, borderColor: colors.border },
  clock: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
