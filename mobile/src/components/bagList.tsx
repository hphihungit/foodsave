// Shared list body for B-15 (category) and B-17 (search results)
import React from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '@/api/client';
import type { Bag } from '@/api/types';
import { useLocation } from '@/context/location';
import { usePull } from '@/hooks/usePull';
import { colors } from '@/theme';
import { BagRow } from './cards';
import { BagFilter, bagQueryParams, SortKey } from './filters';
import { Loading, Text } from './ui';

export const openBag = (id: string) => router.push({ pathname: '/buyer/bag/[id]', params: { id } });

/** GET /bags with search text, sort and B-18 filters, keyed so changes refetch. */
export function useBags({ q, category, sort, filter, enabled = true }: { q?: string; category?: string; sort: SortKey; filter: BagFilter; enabled?: boolean }) {
  const { location } = useLocation();
  const params = bagQueryParams({ q, category, sort, filter, lat: location.lat, lng: location.lng });
  const query = useQuery({
    queryKey: ['bags', 'list', params],
    queryFn: async () => (await api.get<Bag[]>('/bags', { params })).data,
    placeholderData: keepPreviousData,
    enabled,
  });
  return { ...query, params };
}

/** Vertical list of BagRow with loading/error/empty states and pull-to-refresh. */
export function BagList({
  query,
  header,
  empty,
}: {
  query: ReturnType<typeof useBags>;
  header?: React.ReactElement;
  empty?: React.ReactElement;
}) {
  const pull = usePull(query.refetch);
  return (
    <FlatList
      data={query.data ?? []}
      keyExtractor={(b) => b._id}
      renderItem={({ item }) => <BagRow bag={item} onPress={() => openBag(item._id)} />}
      ListHeaderComponent={header}
      ListHeaderComponentStyle={{ marginBottom: 4 }}
      ListEmptyComponent={
        query.isLoading || query.isPlaceholderData ? (
          <Loading style={{ flex: 0, height: 200 }} />
        ) : query.isError ? (
          <Text variant="bodyS" color={colors.error}>
            {errorMessage(query.error)}
          </Text>
        ) : (
          empty
        )
      }
      contentContainerStyle={s.content}
      style={query.isPlaceholderData && s.stale}
      ItemSeparatorComponent={Gap}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl {...pull} tintColor={colors.primary500} />}
    />
  );
}

const Gap = () => <View style={{ height: 12 }} />;

const s = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, flexGrow: 1 },
  stale: { opacity: 0.6 },
});
