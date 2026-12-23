// Building blocks for detail screens (B-19 store, B-20 bag)
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Heart, LucideIcon, Share } from 'lucide-react-native';
import type { LatLng } from '@/api/types';
import { colors, radius } from '@/theme';
import { MediaImage } from './cards';
import { IconButton, Row, Text } from './ui';

/** Full-bleed cover image with floating round back / share / favorite buttons. */
export function CoverHeader({
  uri,
  caption,
  height = 240,
  favorite,
  onShare,
  onFavorite,
  children,
}: {
  uri?: string;
  caption?: string;
  height?: number;
  favorite?: boolean;
  onShare?: () => void;
  onFavorite?: () => void;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ height: height + insets.top }}>
      <MediaImage uri={uri} caption={caption} style={[StyleSheet.absoluteFill, { borderRadius: 0 }]} />
      <Row between style={[s.coverBar, { top: insets.top + 8 }]}>
        <IconButton icon={ArrowLeft} bg={colors.surface} style={s.round} onPress={() => (router.canGoBack() ? router.back() : router.replace('/buyer/home'))} />
        <Row gap={12}>
          {onShare && <IconButton icon={Share} size={20} bg={colors.surface} style={s.round} onPress={onShare} />}
          {onFavorite && (
            <IconButton
              icon={Heart}
              size={20}
              bg={colors.surface}
              style={s.round}
              color={favorite ? colors.error : colors.text}
              fill={favorite ? colors.error : undefined}
              onPress={onFavorite}
            />
          )}
        </Row>
      </Row>
      {children}
    </View>
  );
}

/** Small rounded chip with icon: "★ 4.8 (320)", "0,8 km", "Mở đến 21:00". */
export function InfoPill({ icon: Icon, label, iconColor = colors.textSecondary, fill }: { icon: LucideIcon; label: string; iconColor?: string; fill?: boolean }) {
  return (
    <Row gap={4} style={s.pill}>
      <Icon size={14} color={iconColor} fill={fill ? iconColor : 'transparent'} />
      <Text variant="captionMedium">{label}</Text>
    </Row>
  );
}

/** Blue "you are here" dot for map markers (B-14, B-38). */
export function UserDot() {
  return (
    <View style={s.meHalo}>
      <View style={s.me} />
    </View>
  );
}

/** Non-interactive map preview with one pin. */
export function MiniMap({ location, title, style }: { location?: LatLng; title?: string; style?: StyleProp<ViewStyle> }) {
  if (!location?.lat || !location?.lng) {
    return <MediaImage caption="Bản đồ mini" style={[s.map, style]} />;
  }
  const region = { latitude: location.lat, longitude: location.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 };
  return (
    <View style={[s.map, style]}>
      <MapView style={StyleSheet.absoluteFill} initialRegion={region} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false} toolbarEnabled={false}>
        <Marker coordinate={{ latitude: location.lat, longitude: location.lng }} title={title} pinColor={colors.primary500} />
      </MapView>
    </View>
  );
}

const s = StyleSheet.create({
  coverBar: { position: 'absolute', left: 20, right: 20 },
  round: { width: 40, height: 40, borderRadius: 20 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  meHalo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.infoBg, opacity: 0.95, alignItems: 'center', justifyContent: 'center' },
  me: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.info, borderWidth: 2, borderColor: colors.surface },
  map: { height: 160, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.primary50 },
});
