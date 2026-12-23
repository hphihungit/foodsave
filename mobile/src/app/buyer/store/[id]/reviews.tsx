// B-21 Đánh giá cửa hàng
import React, { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '@/api/client';
import type { Review } from '@/api/types';
import { RatingSummary, ReviewCard } from '@/components/reviews';
import { Chip, Loading, Screen, Text, TopAppBar } from '@/components/ui';
import { colors } from '@/theme';

type ReviewsResponse = { reviews: Review[]; distribution: { star: number; count: number }[] };
const FILTERS = [
  { key: 0, label: 'Tất cả' },
  { key: 5, label: '5 sao' },
  { key: 4, label: '4 sao' },
  { key: 3, label: '3 sao' },
  { key: 2, label: '1–2 sao' },
];

export default function StoreReviews() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [star, setStar] = useState(0);
  const { data, isLoading, error } = useQuery({
    queryKey: ['store', id, 'reviews'],
    queryFn: async () => (await api.get<ReviewsResponse>(`/stores/${id}/reviews`)).data,
  });

  const all = data?.reviews ?? [];
  const avg = all.length ? all.reduce((t, r) => t + r.rating, 0) / all.length : 0;
  const list = star === 0 ? all : star === 2 ? all.filter((r) => r.rating <= 2) : all.filter((r) => r.rating === star);

  return (
    <Screen padded={false} edges={['top']} header={<TopAppBar title="Đánh giá" />}>
      {isLoading ? (
        <Loading />
      ) : error && !data ? (
        <Text color={colors.error} style={{ padding: 20 }}>
          {errorMessage(error)}
        </Text>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r._id}
          renderItem={({ item }) => <ReviewCard review={item} />}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          contentContainerStyle={s.content}
          ListHeaderComponent={
            <View style={{ gap: 16, marginBottom: 16 }}>
              <RatingSummary rating={avg} count={all.length} distribution={data?.distribution ?? []} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={s.chips}>
                {FILTERS.map((f) => (
                  <Chip key={f.key} label={f.label} selected={star === f.key} onPress={() => setStar(f.key)} />
                ))}
              </ScrollView>
            </View>
          }
          ListEmptyComponent={
            <Text color={colors.textSecondary} center>
              Chưa có đánh giá nào{star ? ' ở mức này' : ''}.
            </Text>
          }
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, paddingTop: 4 },
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  chips: { paddingHorizontal: 20, gap: 8 },
});
