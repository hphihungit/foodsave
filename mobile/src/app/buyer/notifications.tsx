// B-23 Thông báo
import React from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Bell, BellOff, Heart, LucideIcon, ShoppingBag, Tag } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { AppNotification } from '@/api/types';
import { EmptyState, Loading, Screen, Text, TopAppBar } from '@/components/ui';
import { colors } from '@/theme';
import { dateVN, timeAgo, timeVN } from '@/utils/format';
import { usePull } from '@/hooks/usePull';
import { exitFlow } from '@/utils/nav';
import { useClock } from '@/hooks/useClock';

const ICONS: Record<string, LucideIcon> = { bag: Bell, order: ShoppingBag, impact: Award, promo: Tag, donation: Heart };

/** Midnight-based day buckets: "Hôm nay", "Hôm qua", "Trước đó". */
function groupByDay(list: AppNotification[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = today.getTime() - 864e5;
  const groups: { title: string; data: AppNotification[] }[] = [
    { title: 'Hôm nay', data: [] },
    { title: 'Hôm qua', data: [] },
    { title: 'Trước đó', data: [] },
  ];
  for (const n of list) {
    const t = new Date(n.createdAt).getTime();
    groups[t >= today.getTime() ? 0 : t >= yesterday ? 1 : 2].data.push(n);
  }
  return groups.filter((g) => g.data.length);
}

/** "3 giờ trước" today, "Hôm qua, 10:15" yesterday, date otherwise. */
function when(iso: string, section: string) {
  if (section === 'Hôm nay') return timeAgo(iso);
  if (section === 'Hôm qua') return `Hôm qua, ${timeVN(iso)}`;
  return `${dateVN(iso)}, ${timeVN(iso)}`;
}

export default function Notifications() {
  useClock();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<AppNotification[]>('/users/me/notifications')).data,
  });
  const pull = usePull(refetch);
  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/users/me/notifications/${id}`),
    onMutate: (id) =>
      qc.setQueryData<AppNotification[]>(['notifications'], (list) => list?.map((n) => (n._id === id ? { ...n, read: true } : n))),
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const open = (n: AppNotification) => {
    if (!n.read) markRead.mutate(n._id);
    if (n.type === 'order') exitFlow('/buyer/orders');
  };

  return (
    <Screen padded={false} edges={['top']} header={<TopAppBar title="Thông báo" />}>
      {isLoading ? (
        <Loading />
      ) : error && !data ? (
        <Text color={colors.error} style={{ padding: 20 }}>
          {errorMessage(error)}
        </Text>
      ) : (
        <SectionList
          sections={groupByDay(data ?? [])}
          keyExtractor={(n) => n._id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
          refreshControl={<RefreshControl {...pull} tintColor={colors.primary500} />}
          renderSectionHeader={({ section }) => (
            <Text variant="bodySMedium" color={colors.textSecondary} style={s.section}>
              {section.title}
            </Text>
          )}
          renderItem={({ item, section }) => {
            const Icon = ICONS[item.type] ?? Bell;
            return (
              <Pressable onPress={() => open(item)} style={({ pressed }) => [s.item, !item.read && s.unread, pressed && { opacity: 0.8 }]}>
                <View style={[s.icon, !item.read && { backgroundColor: colors.surface }]}>
                  <Icon size={20} color={colors.primary500} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyMedium">{item.title}</Text>
                  <Text variant="bodyS" color={colors.textSecondary}>
                    {item.body}
                  </Text>
                  <Text variant="caption" color={colors.textTertiary}>
                    {when(item.createdAt, section.title)}
                  </Text>
                </View>
                {!item.read && <View style={s.dot} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={<EmptyState icon={BellOff} title="Chưa có thông báo" message="Thông báo về đơn hàng và túi mới sẽ hiện ở đây." style={{ padding: 20 }} />}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  item: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingVertical: 14 },
  unread: { backgroundColor: colors.primary50 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success, marginTop: 6 },
});
