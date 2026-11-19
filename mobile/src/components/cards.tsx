import React, { useState } from 'react';
import { Image, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { ChevronRight, Clock, Heart, ImageIcon, Search, SlidersHorizontal, Star } from 'lucide-react-native';
import { imageUrl } from '@/api/client';
import type { Bag, Store } from '@/api/types';
import { colors, radius, shadow } from '@/theme';
import { km, money, num, pickupToday } from '@/utils/format';
import { Row, Text } from './ui';

// ---------------------------------------------------------------- Media/Image Placeholder
/** Shows the remote image when there is one, otherwise the green Figma placeholder. */
export function MediaImage({ uri, caption, style, iconOnly }: { uri?: string; caption?: string; style?: StyleProp<ViewStyle>; iconOnly?: boolean }) {
  const src = imageUrl(uri);
  // Remember which URL failed, so a new URL renders right away (no reset effect, no flash).
  const [failedSrc, setFailedSrc] = useState<string>();
  return (
    <View style={[s.media, style]}>
      {src && failedSrc !== src ? (
        <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailedSrc(src)} />
      ) : (
        <>
          <ImageIcon size={24} color={colors.primary700} />
          {!iconOnly && !!caption && (
            <Text variant="caption" color={colors.primary700} center>
              {caption}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- Search Bar
/** Search field + green filter button. On home it is a button that opens B-16. */
export function SearchBar({ placeholder = 'Tìm cửa hàng, món ăn...', onPress, onFilter }: { placeholder?: string; onPress?: () => void; onFilter?: () => void }) {
  return (
    <Row gap={10}>
      <Pressable onPress={onPress} style={s.searchField}>
        <Search size={20} color={colors.textTertiary} />
        <Text variant="bodyS" color={colors.textTertiary} numberOfLines={1} style={{ flex: 1 }}>
          {placeholder}
        </Text>
      </Pressable>
      <Pressable onPress={onFilter ?? onPress} style={({ pressed }) => [s.filterBtn, pressed && { opacity: 0.85 }]}>
        <SlidersHorizontal size={22} color={colors.onPrimary} />
      </Pressable>
    </Row>
  );
}

// ---------------------------------------------------------------- Card/Surprise Bag (240w)
export function BagCard({
  bag,
  favorite,
  onPress,
  onToggleFavorite,
  style,
}: {
  bag: Bag;
  favorite?: boolean;
  onPress?: () => void;
  onToggleFavorite?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const store = bag.store;
  const distance = km(bag.distance);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.bagCard, pressed && { opacity: 0.92 }, style]}>
      <View style={s.bagMedia}>
        <MediaImage uri={bag.image} caption={`Ảnh: ${(bag.category ?? 'túi bất ngờ').toLowerCase()}`} style={[StyleSheet.absoluteFill, { borderRadius: 0 }]} />
        <View style={s.stockBadge}>
          <Text variant="captionMedium" color={colors.onPrimary}>
            Còn {bag.quantity} túi
          </Text>
        </View>
        <Pressable onPress={onToggleFavorite} hitSlop={8} style={s.fav}>
          <Heart size={18} color={favorite ? colors.error : colors.text} fill={favorite ? colors.error : 'transparent'} />
        </Pressable>
      </View>
      <View style={s.bagInfo}>
        <Row gap={4}>
          {store?.logo ? <Image source={{ uri: imageUrl(store.logo) }} style={s.avatar} /> : <View style={s.avatar} />}
          <Text variant="captionMedium" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {store?.name}
          </Text>
          <View style={{ flex: 1 }} />
          {!!store?.rating && (
            <>
              <Star size={12} color={colors.accent500} fill={colors.accent500} />
              <Text variant="captionMedium" color={colors.textSecondary}>
                {num(store.rating)}
                {distance ? ' ·' : ''}
              </Text>
            </>
          )}
          {!!distance && (
            <Text variant="captionMedium" color={colors.textSecondary}>
              {distance}
            </Text>
          )}
        </Row>
        <Text variant="bodyMedium" numberOfLines={1}>
          {bag.title}
        </Text>
        <Row gap={4}>
          <Clock size={16} color={colors.textSecondary} />
          <Text variant="caption" color={colors.textSecondary}>
            {pickupToday(bag.pickupStart, bag.pickupEnd)}
          </Text>
        </Row>
        <Row gap={6}>
          <Text variant="h3" color={colors.primary500}>
            {money(bag.price)}
          </Text>
          {!!bag.originalPrice && (
            <Text variant="caption" color={colors.textTertiary} style={{ textDecorationLine: 'line-through' }}>
              {money(bag.originalPrice)}
            </Text>
          )}
        </Row>
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Card/Store (80h)
export function StoreCard({ store, onPress, style }: { store: Store; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const meta = [store.category, km(store.distance)].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.storeCard, pressed && { opacity: 0.92 }, style]}>
      <MediaImage uri={store.logo} caption="Logo" style={s.logo} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyMedium" numberOfLines={1}>
          {store.name}
        </Text>
        <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {meta}
        </Text>
        <Row gap={4}>
          {store.rating ? (
            <>
              <Star size={12} color={colors.accent500} fill={colors.accent500} />
              <Text variant="captionMedium">
                {num(store.rating)} ({store.reviewCount ?? 0})
              </Text>
            </>
          ) : (
            <Text variant="captionMedium" color={colors.primary500}>
              Mới
            </Text>
          )}
          {!!store.bagsLeft && (
            <Text variant="captionMedium" color={colors.accent500}>
              · Còn {store.bagsLeft} túi
            </Text>
          )}
        </Row>
      </View>
      <ChevronRight size={24} color={colors.textTertiary} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  media: { backgroundColor: colors.primary50, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 6 },
  searchField: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterBtn: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primary500, alignItems: 'center', justifyContent: 'center' },
  bagCard: { width: 240, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  bagMedia: { height: 130, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, overflow: 'hidden' },
  stockBadge: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.accent500 },
  fav: { position: 'absolute', top: 10, right: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  bagInfo: { padding: 12, gap: 6 },
  avatar: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary50 },
  storeCard: { height: 80, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  logo: { width: 56, height: 56 },
});
