import React, { useState } from 'react';
import { Image, Pressable, StyleProp, StyleSheet, TextInput, View, ViewStyle } from 'react-native';
import { ChevronRight, Clock, Heart, ImageIcon, Search, SlidersHorizontal, Star, X } from 'lucide-react-native';
import { imageUrl } from '@/api/client';
import type { Bag, Store } from '@/api/types';
import { colors, fonts, radius, shadow } from '@/theme';
import { km, money, num, pickupLabel } from '@/utils/format';
import { Row, Text } from './ui';
import { useClock } from '@/hooks/useClock';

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
/**
 * Search field + green filter button.
 * As a button (home, map) it only needs `onPress`; pass `value`/`onChangeText` to make it an input (B-16/B-17).
 */
export function SearchBar({
  placeholder = 'Tìm cửa hàng, món ăn...',
  onPress,
  onFilter,
  filterCount = 0,
  value,
  onChangeText,
  onSubmit,
  autoFocus,
  style,
}: {
  placeholder?: string;
  onPress?: () => void;
  onFilter?: () => void;
  filterCount?: number;
  value?: string;
  onChangeText?: (v: string) => void;
  onSubmit?: () => void;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const editable = !!onChangeText;
  return (
    <Row gap={10} style={style}>
      <Pressable onPress={onPress} disabled={editable} style={s.searchField}>
        <Search size={20} color={colors.textTertiary} />
        {editable ? (
          <TextInput
            value={value}
            onChangeText={onChangeText}
            onSubmitEditing={onSubmit}
            autoFocus={autoFocus}
            placeholder={placeholder}
            placeholderTextColor={colors.textTertiary}
            returnKeyType="search"
            style={s.searchInput}
          />
        ) : (
          <Text variant="bodyS" color={colors.textTertiary} numberOfLines={1} style={{ flex: 1 }}>
            {placeholder}
          </Text>
        )}
        {editable && !!value && (
          <Pressable onPress={() => onChangeText?.('')} hitSlop={8}>
            <X size={18} color={colors.textTertiary} />
          </Pressable>
        )}
      </Pressable>
      {(onFilter || !editable) && (
        <Pressable onPress={onFilter ?? onPress} style={({ pressed }) => [s.filterBtn, pressed && { opacity: 0.85 }]}>
          <SlidersHorizontal size={22} color={colors.onPrimary} />
          {filterCount > 0 && (
            <View style={s.filterBadge}>
              <Text variant="captionMedium" color={colors.onPrimary}>
                {filterCount}
              </Text>
            </View>
          )}
        </Pressable>
      )}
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
  useClock();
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
            {pickupLabel(bag.pickupStart, bag.pickupEnd, bag.pickupDay)}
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

// ---------------------------------------------------------------- Card/Surprise Bag horizontal (list rows, map card)
export function BagRow({ bag, store: storeProp, onPress, style }: { bag: Bag | Omit<Bag, 'store'>; store?: Store; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  useClock();
  const store = storeProp ?? ('store' in bag ? bag.store : undefined);
  const distance = km('distance' in bag ? bag.distance : store?.distance);
  const soldOut = bag.status !== 'active' || bag.quantity <= 0;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.92 }, style]}>
      <View style={s.rowMedia}>
        <MediaImage uri={bag.image} caption={`Ảnh: ${(bag.category ?? 'túi bất ngờ').toLowerCase()}`} style={StyleSheet.absoluteFill} />
        <View style={[s.rowBadge, soldOut && { backgroundColor: colors.textTertiary }]}>
          <Text variant="captionMedium" color={colors.onPrimary}>
            {soldOut ? 'Hết túi' : `Còn ${bag.quantity} túi`}
          </Text>
        </View>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Row gap={4}>
          {store?.logo ? <Image source={{ uri: imageUrl(store.logo) }} style={s.avatar} /> : <View style={s.avatar} />}
          <Text variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {store?.name}
          </Text>
          <View style={{ flex: 1 }} />
          {!!store?.rating && <Star size={12} color={colors.accent500} fill={colors.accent500} />}
          <Text variant="caption" color={colors.textSecondary}>
            {[store?.rating ? num(store.rating) : '', distance].filter(Boolean).join(' · ')}
          </Text>
        </Row>
        <Text variant="bodyMedium" numberOfLines={1}>
          {bag.title}
        </Text>
        <Row gap={4}>
          <Clock size={14} color={colors.textSecondary} />
          <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {pickupLabel(bag.pickupStart, bag.pickupEnd, bag.pickupDay)}
          </Text>
        </Row>
        <Row gap={6}>
          <Text variant="h3" color={soldOut ? colors.textTertiary : colors.primary500}>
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
          {store.bagsLeft !== undefined && (
            <Text variant="captionMedium" color={colors.accent500}>
              {store.bagsLeft > 0 ? `· Còn ${store.bagsLeft} túi` : '· Hết túi hôm nay'}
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
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.text, paddingVertical: 0 },
  filterBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: colors.accent500,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  row: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  rowMedia: { width: 96, height: 104, borderRadius: radius.md, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 8 },
  rowBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.accent500 },
});
