import { Alert, Linking, Platform } from 'react-native';

export type TravelMode = 'walk' | 'bike' | 'car';

/** Opens turn-by-turn directions in Apple Maps (iOS) / Google Maps (Android). */
export function openDirections(lat?: number, lng?: number, label?: string, mode: TravelMode = 'walk') {
  if (lat === undefined || lng === undefined) return Alert.alert('Chưa có vị trí', 'Cửa hàng chưa cập nhật vị trí trên bản đồ.');
  const q = encodeURIComponent(label ?? '');
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}&q=${q}&dirflg=${mode === 'walk' ? 'w' : 'd'}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=${mode === 'walk' ? 'walking' : mode === 'bike' ? 'two-wheeler' : 'driving'}`;
  Linking.openURL(url).catch(() => Alert.alert('Không mở được bản đồ'));
}

/** Straight-line distance in km (haversine), same formula as the server. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

/** Rough travel estimate: streets are ~1.3× the straight line; average city speeds in km/h. */
const SPEED: Record<TravelMode, number> = { walk: 4.8, bike: 22, car: 18 };
export const ROAD_FACTOR = 1.3;
export function travelEstimate(straightKm: number, mode: TravelMode) {
  const km = straightKm * ROAD_FACTOR;
  return { km, minutes: Math.max(1, Math.round((km / SPEED[mode]) * 60)) };
}
