// Review blocks shared by B-19 (store tab) and B-21 (all reviews)
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { imageUrl } from '@/api/client';
import type { Review } from '@/api/types';
import { colors, fonts, radius, shadow } from '@/theme';
import { initials, num, timeAgo } from '@/utils/format';
import { Row, Text } from './ui';

export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <Row gap={2}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} color={colors.accent500} fill={i <= Math.round(value) ? colors.accent500 : 'transparent'} />
      ))}
    </Row>
  );
}

/** Big average + 5→1 star distribution bars. */
export function RatingSummary({ rating, count, distribution }: { rating: number; count: number; distribution: { star: number; count: number }[] }) {
  const max = Math.max(1, ...distribution.map((d) => d.count));
  return (
    <Row gap={20} style={s.summary}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text style={s.big}>{num(rating)}</Text>
        <Stars value={rating} />
        <Text variant="caption" color={colors.textSecondary}>
          {count} đánh giá
        </Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        {distribution.map((d) => (
          <Row key={d.star} gap={8}>
            <Text variant="caption" color={colors.textSecondary} style={{ width: 10 }}>
              {d.star}
            </Text>
            <View style={s.bar}>
              <View style={[s.fill, { width: `${(d.count / max) * 100}%` }]} />
            </View>
          </Row>
        ))}
      </View>
    </Row>
  );
}

export function ReviewCard({ review }: { review: Review }) {
  return (
    <View style={s.card}>
      <Row gap={12}>
        <View style={s.avatar}>
          <Text variant="bodySMedium" color={colors.primary700}>
            {initials(review.buyer?.name)}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyMedium">{review.buyer?.name ?? 'Người dùng FoodSave'}</Text>
          <Text variant="caption" color={colors.textTertiary}>
            {timeAgo(review.createdAt)}
          </Text>
        </View>
        <Stars value={review.rating} />
      </Row>
      {!!review.tags?.length && (
        <View style={s.tags}>
          {review.tags.map((t) => (
            <View key={t} style={s.tag}>
              <Text variant="caption" color={colors.primary700}>
                {t}
              </Text>
            </View>
          ))}
        </View>
      )}
      {!!review.comment && <Text variant="bodyS">{review.comment}</Text>}
      {!!review.images?.length && (
        <View style={s.photos}>
          {review.images.map((u) => (
            <Image key={u} source={{ uri: imageUrl(u) }} style={s.photo} />
          ))}
        </View>
      )}
      {!!review.reply && (
        <View style={s.reply}>
          <Text variant="captionMedium">Phản hồi từ cửa hàng</Text>
          <Text variant="bodyS" color={colors.textSecondary}>
            {review.reply}
          </Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  summary: { padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  big: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 48, color: colors.text },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent500 },
  card: { padding: 16, gap: 10, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary50 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.primary50 },
  reply: { padding: 12, gap: 2, borderRadius: radius.md, backgroundColor: colors.bg },
});
