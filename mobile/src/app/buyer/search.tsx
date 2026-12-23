// B-16 Tìm kiếm · B-17 Kết quả tìm kiếm · B-24 Không có kết quả
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, Leaf, Search, ShoppingBag, X } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Store } from '@/api/types';
import { useLocation } from '@/context/location';
import { BagList, useBags } from '@/components/bagList';
import { SearchBar, StoreCard } from '@/components/cards';
import { activeFilters, BagFilter, DEFAULT_FILTER, FilterSheet, MAX_DISTANCE, SortBar, SortKey } from '@/components/filters';
import { Button, Chip, EmptyState, IconButton, LinkText, Loading, Row, Screen, SegmentTabs, Text } from '@/components/ui';
import { colors } from '@/theme';
import { POPULAR_SEARCHES } from '@/utils/constants';
import { num } from '@/utils/format';
import { RECENT_SEARCH_KEY } from '@/utils/keys';

const CATEGORIES = [
  { name: 'Bánh mì', icon: ShoppingBag },
  { name: 'Cơm', icon: ShoppingBag },
  { name: 'Bánh ngọt', icon: ShoppingBag },
  { name: 'Trái cây', icon: Leaf },
];
const MAX_RECENT = 8;

type Tab = 'bags' | 'stores';

export default function SearchScreen() {
  const { location } = useLocation();
  const [text, setText] = useState('');
  const [q, setQ] = useState<string>(); // submitted query; undefined = B-16 suggestions
  const [recent, setRecent] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('bags');
  const [sort, setSort] = useState<SortKey>('near');
  const [filter, setFilter] = useState<BagFilter>(DEFAULT_FILTER);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(RECENT_SEARCH_KEY)
      .then((v) => v && setRecent(JSON.parse(v)))
      .catch(() => {});
  }, []);
  const saveRecent = (list: string[]) => {
    setRecent(list);
    AsyncStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list)).catch(() => {});
  };

  const submit = (value = text) => {
    const v = value.trim();
    if (!v) return;
    setText(v);
    setQ(v);
    saveRecent([v, ...recent.filter((r) => r.toLowerCase() !== v.toLowerCase())].slice(0, MAX_RECENT));
  };
  const onChangeText = (v: string) => {
    setText(v);
    if (!v) setQ(undefined); // clearing the field goes back to suggestions
  };

  const searching = q !== undefined;
  const bags = useBags({ q, sort, filter, enabled: searching });
  const stores = useQuery({
    queryKey: ['stores', 'search', q, location.lat, location.lng],
    queryFn: async () => (await api.get<Store[]>('/stores', { params: { q, lat: location.lat, lng: location.lng } })).data,
    enabled: searching,
  });

  const header = (
    <Row gap={8} style={s.header}>
      <IconButton icon={ArrowLeft} onPress={() => (searching ? onChangeText('') : router.back())} />
      <SearchBar
        style={{ flex: 1 }}
        placeholder="Bạn muốn tìm gì hôm nay?"
        value={text}
        onChangeText={onChangeText}
        onSubmit={() => submit()}
        autoFocus={!searching}
        onFilter={searching ? () => setSheet(true) : undefined}
        filterCount={activeFilters(filter)}
      />
    </Row>
  );

  if (!searching) {
    return (
      <Screen padded={false} edges={['top']} header={header}>
        <ScrollView contentContainerStyle={s.suggest} keyboardShouldPersistTaps="handled">
          {recent.length > 0 && (
            <View style={{ gap: 4 }}>
              <Row between>
                <Text variant="h3">Tìm kiếm gần đây</Text>
                <LinkText onPress={() => saveRecent([])}>Xóa tất cả</LinkText>
              </Row>
              {recent.map((r) => (
                <Row key={r} gap={12} style={s.recent}>
                  <Pressable onPress={() => submit(r)} style={s.recentText}>
                    <Clock size={18} color={colors.textSecondary} />
                    <Text numberOfLines={1} style={{ flex: 1 }}>
                      {r}
                    </Text>
                  </Pressable>
                  <IconButton icon={X} size={18} color={colors.textTertiary} onPress={() => saveRecent(recent.filter((x) => x !== r))} />
                </Row>
              ))}
            </View>
          )}

          <View style={{ gap: 12 }}>
            <Text variant="h3">Tìm kiếm phổ biến</Text>
            <View style={s.wrap}>
              {POPULAR_SEARCHES.map((p) => (
                <Chip key={p} label={p} onPress={() => submit(p)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 12 }}>
            <Text variant="h3">Danh mục</Text>
            <Row between>
              {CATEGORIES.map(({ name, icon: Icon }) => (
                <Pressable key={name} onPress={() => router.push({ pathname: '/buyer/category', params: { name } })} style={s.cat}>
                  <View style={s.catIcon}>
                    <Icon size={24} color={colors.primary500} />
                  </View>
                  <Text variant="captionMedium">{name}</Text>
                </Pressable>
              ))}
            </Row>
          </View>
        </ScrollView>
      </Screen>
    );
  }

  const bagCount = bags.data?.length;
  const storeCount = stores.data?.length;
  const filtered = activeFilters(filter) > 0;
  // B-24: shown in the bags tab when nothing matches.
  const noResults = (
    <EmptyState
      icon={Search}
      title="Không tìm thấy kết quả"
      message={`Chưa có túi bất ngờ nào khớp với “${q}”${filter.maxDistance < MAX_DISTANCE ? ` trong bán kính ${num(filter.maxDistance)} km` : ''}. Thử từ khóa khác${filtered ? ' hoặc nới bộ lọc' : ''} nhé.`}
      style={{ flex: 1, justifyContent: 'center' }}
    >
      <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 24 }}>
        {filter.maxDistance < MAX_DISTANCE && (
          <Button label={`Mở rộng bán kính lên ${MAX_DISTANCE} km`} onPress={() => setFilter({ ...filter, maxDistance: MAX_DISTANCE })} />
        )}
        {filtered && <Button label="Xóa bộ lọc" variant="secondary" onPress={() => setFilter(DEFAULT_FILTER)} />}
      </View>
    </EmptyState>
  );

  return (
    <Screen padded={false} edges={['top']} header={header}>
      <SegmentTabs
        style={s.tabs}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'bags', label: `Túi bất ngờ${bagCount !== undefined ? ` (${bagCount})` : ''}` },
          { key: 'stores', label: `Cửa hàng${storeCount !== undefined ? ` (${storeCount})` : ''}` },
        ]}
      />
      {tab === 'bags' ? (
        <BagList query={bags} header={<SortBar label value={sort} onChange={setSort} />} empty={noResults} />
      ) : stores.isLoading ? (
        <Loading />
      ) : stores.isError && !stores.data ? (
        <Text variant="bodyS" color={colors.error} style={{ padding: 20 }}>
          {errorMessage(stores.error)}
        </Text>
      ) : (
        <FlatList
          data={stores.data}
          keyExtractor={(st) => st._id}
          contentContainerStyle={s.storeList}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          renderItem={({ item }) => <StoreCard store={item} onPress={() => router.push({ pathname: '/buyer/store/[id]', params: { id: item._id } })} />}
          ListEmptyComponent={<EmptyState icon={Search} title="Không tìm thấy cửa hàng" message={`Không có cửa hàng nào tên “${q}”.`} />}
        />
      )}
      <FilterSheet
        visible={sheet}
        value={filter}
        q={q}
        onClose={() => setSheet(false)}
        onApply={(f) => {
          setFilter(f);
          setTab('bags'); // filters apply to bags only
          setSheet(false);
        }}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  header: { paddingLeft: 8, paddingRight: 20, paddingVertical: 8 },
  suggest: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 24 },
  recent: { minHeight: 40 },
  recentText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: { alignItems: 'center', gap: 8, width: 72 },
  catIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center' },
  tabs: { marginHorizontal: 20, marginBottom: 12 },
  storeList: { padding: 20, paddingTop: 4 },
});
