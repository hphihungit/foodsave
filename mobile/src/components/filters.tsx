// B-18 Bộ lọc + sort bar shared by B-15 / B-17
import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Bag } from '@/api/types';
import { useLocation } from '@/context/location';
import { colors } from '@/theme';
import { FILTER_CATEGORIES } from '@/utils/constants';
import { num } from '@/utils/format';
import { BottomSheet, Button, Chip, LinkText, Row, Text, Toggle } from './ui';

export type Slot = 'morning' | 'noon' | 'afternoon' | 'evening';
export type PriceRange = 'lt30' | '30to50' | 'gt50';
export type SortKey = 'near' | 'cheap' | 'rating' | 'ending';

export type BagFilter = {
  maxDistance: number;
  slots: Slot[];
  categories: string[];
  price?: PriceRange;
  inStock: boolean;
  openNow: boolean;
};

export const MAX_DISTANCE = 5;
export const DEFAULT_FILTER: BagFilter = { maxDistance: MAX_DISTANCE, slots: [], categories: [], inStock: true, openNow: false };

const SLOTS: { key: Slot; label: string }[] = [
  { key: 'morning', label: 'Sáng' },
  { key: 'noon', label: 'Trưa' },
  { key: 'afternoon', label: 'Chiều' },
  { key: 'evening', label: 'Tối' },
];
const PRICES: { key: PriceRange; label: string; min?: number; max?: number }[] = [
  { key: 'lt30', label: 'Dưới 30k', max: 29999 },
  { key: '30to50', label: '30k – 50k', min: 30000, max: 50000 },
  { key: 'gt50', label: 'Trên 50k', min: 50001 },
];
export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'near', label: 'Gần nhất' },
  { key: 'cheap', label: 'Giá thấp' },
  { key: 'rating', label: 'Đánh giá cao' },
  { key: 'ending', label: 'Sắp hết giờ' },
];

/** Filter → GET /bags query params. */
export function filterParams(f: BagFilter) {
  const price = PRICES.find((p) => p.key === f.price);
  return {
    maxDistance: f.maxDistance < MAX_DISTANCE ? f.maxDistance : undefined,
    slots: f.slots.length ? f.slots.join(',') : undefined,
    category: f.categories.length ? f.categories.join(',') : undefined,
    minPrice: price?.min,
    maxPrice: price?.max,
    includeSoldOut: f.inStock ? undefined : 1,
    openNow: f.openNow ? 1 : undefined,
  };
}

/** Full GET /bags params for a screen (search text / fixed category + sort + filter). */
export function bagQueryParams({ q, category, sort, filter, lat, lng }: { q?: string; category?: string; sort?: SortKey; filter: BagFilter; lat: number; lng: number }) {
  return {
    ...filterParams(filter),
    q: q || undefined,
    // A category screen keeps its own category even if the filter adds more.
    ...(category && { category: [category, ...filter.categories.filter((c) => c !== category)].join(',') }),
    sort,
    lat,
    lng,
  };
}

/** Number of non-default filters (badge on the filter button). */
export function activeFilters(f: BagFilter) {
  return (
    (f.maxDistance < MAX_DISTANCE ? 1 : 0) + f.slots.length + f.categories.length + (f.price ? 1 : 0) + (f.inStock ? 0 : 1) + (f.openNow ? 1 : 0)
  );
}

const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

// ---------------------------------------------------------------- Sort bar ("Sắp xếp: [Gần nhất] [Giá thấp] …")
export function SortBar({ value, onChange, label }: { value: SortKey; onChange: (s: SortKey) => void; label?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={s.sortRow}>
      {label && (
        <Text variant="bodyS" color={colors.textSecondary}>
          Sắp xếp:
        </Text>
      )}
      {SORTS.map((o) => (
        <Chip key={o.key} label={o.label} selected={o.key === value} onPress={() => onChange(o.key)} />
      ))}
    </ScrollView>
  );
}

// ---------------------------------------------------------------- Distance slider (0 – 5 km, 0.5 km steps)
function DistanceSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const set = (x: number) => {
    const w = widthRef.current;
    if (!w) return;
    const v = Math.round((Math.min(Math.max(x, 0), w) / w) * MAX_DISTANCE * 2) / 2;
    onChangeRef.current(Math.max(0.5, v));
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => set(e.nativeEvent.locationX),
      onPanResponderMove: (e) => set(e.nativeEvent.locationX),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;
  const pct = value / MAX_DISTANCE;
  return (
    <View>
      <View
        {...pan.panHandlers}
        style={s.track}
        onLayout={(e) => {
          widthRef.current = e.nativeEvent.layout.width;
          setWidth(e.nativeEvent.layout.width);
        }}
      >
        <View style={s.rail} pointerEvents="none" />
        <View style={[s.rail, s.fill, { width: width * pct }]} pointerEvents="none" />
        <View style={[s.thumb, { left: width * pct - 12 }]} pointerEvents="none" />
      </View>
      <Row between>
        <Text variant="caption" color={colors.textTertiary}>
          0 km
        </Text>
        <Text variant="caption" color={colors.textTertiary}>
          {MAX_DISTANCE}+ km
        </Text>
      </Row>
    </View>
  );
}

// ---------------------------------------------------------------- B-18 sheet
export function FilterSheet({
  visible,
  value,
  onClose,
  onApply,
  q,
  category,
}: {
  visible: boolean;
  value: BagFilter;
  onClose: () => void;
  onApply: (f: BagFilter) => void;
  /** Fixed search text / category of the screen, so the live count matches its list. */
  q?: string;
  category?: string;
}) {
  const { location } = useLocation();
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  const patch = (p: Partial<BagFilter>) => setDraft((d) => ({ ...d, ...p }));

  const params = bagQueryParams({ q, category, filter: draft, lat: location.lat, lng: location.lng });
  const count = useQuery({
    queryKey: ['bags', 'count', params],
    queryFn: async () => (await api.get<Bag[]>('/bags', { params })).data.length,
    enabled: visible,
  });

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Bộ lọc"
      right={<LinkText onPress={() => setDraft(DEFAULT_FILTER)}>Đặt lại</LinkText>}
      footer={
        <Row gap={12}>
          <Button label="Hủy" variant="secondary" onPress={onClose} style={{ flex: 1 }} full={false} />
          <Button
            label={count.data === undefined ? 'Xem kết quả' : `Xem ${count.data} kết quả`}
            loading={count.isFetching && count.data === undefined}
            onPress={() => onApply(draft)}
            style={{ flex: 1.4 }}
            full={false}
          />
        </Row>
      }
    >
      <View style={{ gap: 12 }}>
        <Row between>
          <Text variant="h3">Khoảng cách</Text>
          <Text variant="bodySMedium" color={colors.primary500}>
            {draft.maxDistance < MAX_DISTANCE ? `Trong ${num(draft.maxDistance)} km` : 'Mọi khoảng cách'}
          </Text>
        </Row>
        <DistanceSlider value={draft.maxDistance} onChange={(v) => patch({ maxDistance: v })} />
      </View>

      <Group title="Khung giờ nhận">
        {SLOTS.map((o) => (
          <Chip key={o.key} label={o.label} selected={draft.slots.includes(o.key)} onPress={() => patch({ slots: toggleIn(draft.slots, o.key) })} />
        ))}
      </Group>

      <Group title="Loại đồ ăn">
        {FILTER_CATEGORIES.map((c) => (
          <Chip key={c} label={c} selected={draft.categories.includes(c)} onPress={() => patch({ categories: toggleIn(draft.categories, c) })} />
        ))}
      </Group>

      <Group title="Mức giá">
        {PRICES.map((o) => (
          <Chip key={o.key} label={o.label} selected={draft.price === o.key} onPress={() => patch({ price: draft.price === o.key ? undefined : o.key })} />
        ))}
      </Group>

      <Row between>
        <Text>Chỉ hiện túi còn hàng</Text>
        <Toggle value={draft.inStock} onChange={(v) => patch({ inStock: v })} />
      </Row>
      <Row between>
        <Text>Cửa hàng đang mở cửa</Text>
        <Toggle value={draft.openNow} onChange={(v) => patch({ openNow: v })} />
      </Row>
    </BottomSheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text variant="h3">{title}</Text>
      <View style={s.wrap}>{children}</View>
    </View>
  );
}

const s = StyleSheet.create({
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  sortRow: { paddingHorizontal: 20, gap: 8, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  track: { height: 32, justifyContent: 'center' },
  rail: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, backgroundColor: colors.border },
  fill: { right: undefined, backgroundColor: colors.primary500 },
  thumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary500,
  },
});
