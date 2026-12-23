// B-15 Danh mục – Bánh ngọt
import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { PackageOpen, SlidersHorizontal } from 'lucide-react-native';
import { BagList, useBags } from '@/components/bagList';
import { activeFilters, BagFilter, DEFAULT_FILTER, FilterSheet, SortBar, SortKey } from '@/components/filters';
import { EmptyState, IconButton, Screen, Text, TopAppBar } from '@/components/ui';
import { colors } from '@/theme';

export default function CategoryScreen() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const category = name || undefined;
  // "Xem tất cả" from home's "Sắp hết giờ gần bạn" has no category → sort by ending time.
  const [sort, setSort] = useState<SortKey>(category ? 'near' : 'ending');
  const [filter, setFilter] = useState<BagFilter>(DEFAULT_FILTER);
  const [sheet, setSheet] = useState(false);
  const bags = useBags({ category, sort, filter });
  const n = activeFilters(filter);

  return (
    <Screen
      padded={false}
      edges={['top']}
      header={
        <TopAppBar
          title={category ?? 'Sắp hết giờ gần bạn'}
          right={<IconButton icon={SlidersHorizontal} badge={n > 0} onPress={() => setSheet(true)} />}
        />
      }
    >
      <BagList
        query={bags}
        header={
          <View style={{ gap: 12 }}>
            <SortBar value={sort} onChange={setSort} />
            {!!bags.data && (
              <Text variant="bodyS" color={colors.textSecondary}>
                <Text variant="bodySMedium">{bags.data.length} túi bất ngờ</Text> đang chờ bạn giải cứu
              </Text>
            )}
          </View>
        }
        empty={
          <EmptyState
            icon={PackageOpen}
            title="Chưa có túi nào"
            message={`Hiện chưa có túi ${category ? `"${category}" ` : ''}phù hợp quanh bạn. Quay lại sau nhé!`}
          />
        }
      />
      <FilterSheet
        visible={sheet}
        value={filter}
        category={category}
        onClose={() => setSheet(false)}
        onApply={(f) => {
          setFilter(f);
          setSheet(false);
        }}
      />
    </Screen>
  );
}
