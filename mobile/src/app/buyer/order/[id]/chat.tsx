// B-42 Chat với cửa hàng (one thread per order, polled every 5 s)
import React, { useRef, useState } from 'react';
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, Phone, SendHorizontal } from 'lucide-react-native';
import { api, errorMessage, imageUrl } from '@/api/client';
import type { Message, Order } from '@/api/types';
import { MediaImage } from '@/components/cards';
import { StatusBadge } from '@/components/orders';
import { pickAndUpload } from '@/components/photos';
import { Chip, IconButton, LinkText, Row, Text } from '@/components/ui';
import { colors, fonts, radius } from '@/theme';
import { dateVN, timeVN } from '@/utils/format';
import { callPhone } from '@/utils/nav';
import { slotLabel } from '@/utils/orders';
import { useClock } from '@/hooks/useClock';

const QUICK = ['Tôi đang đến', 'Cửa hàng ở đâu?', 'Cảm ơn!'];

/** "Hôm nay" / "Hôm qua" / dd/mm/yyyy */
function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(Date.now() - 864e5);
  if (d.toDateString() === today.toDateString()) return 'Hôm nay';
  if (d.toDateString() === y.toDateString()) return 'Hôm qua';
  return dateVN(iso);
}

export default function Chat() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const list = useRef<FlatList<Message>>(null);
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);

  const { data: order } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
  });
  const messages = useQuery({
    queryKey: ['messages', id],
    queryFn: async () => (await api.get<Message[]>(`/orders/${id}/messages`)).data,
    refetchInterval: 5000,
  });
  const send = useMutation({
    mutationFn: async (body: { text?: string; image?: string }) => (await api.post<Message>(`/orders/${id}/messages`, body)).data,
    onSuccess: (msg) => {
      qc.setQueryData<Message[]>(['messages', id], (prev) => [...(prev ?? []).filter((m) => m._id !== msg._id), msg]);
      qc.invalidateQueries({ queryKey: ['messages', id] });
    },
    onError: (e) => Alert.alert('Không gửi được tin nhắn', errorMessage(e)),
  });

  const sendText = () => {
    const v = text.trim();
    if (!v || send.isPending) return;
    setText('');
    // On error give the text back, before anything typed meanwhile.
    send.mutateAsync({ text: v }).catch(() => setText((typed) => [v, typed].filter(Boolean).join('\n')));
  };
  const sendPhoto = async () => {
    setUploading(true);
    try {
      const url = await pickAndUpload();
      if (url) send.mutate({ image: url });
    } catch (e) {
      Alert.alert('Không tải được ảnh', errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const data = messages.data ?? [];
  const store = order?.store;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Row gap={10} style={[s.header, { paddingTop: insets.top + 6 }]}>
        <IconButton icon={ArrowLeft} onPress={() => router.back()} />
        <MediaImage uri={store?.logo} iconOnly style={s.avatar} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyMedium" numberOfLines={1}>
            {store?.name ?? 'Cửa hàng'}
          </Text>
          <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
            Về đơn #{order?.code ?? ''}
          </Text>
        </View>
        {!!store?.phone && (
          <IconButton icon={Phone} size={20} color={colors.primary500} bg={colors.primary50} onPress={() => callPhone(store.phone)} />
        )}
      </Row>

      <FlatList
        ref={list}
        data={data}
        keyExtractor={(m) => m._id}
        contentContainerStyle={s.list}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          order ? (
            <Pressable onPress={() => router.back()} style={s.orderCard}>
              <MediaImage uri={order.items?.[0]?.image ?? order.bag?.image} iconOnly style={s.orderThumb} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodySMedium" numberOfLines={1}>
                  Đơn #{order.code} · {order.qty} túi bất ngờ
                </Text>
                <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {slotLabel(order)}
                </Text>
              </View>
              <StatusBadge status={order.status} />
            </Pressable>
          ) : null
        }
        ListEmptyComponent={
          messages.isLoading ? null : messages.error && !messages.data ? (
            <View style={{ alignItems: 'center', gap: 8, marginTop: 24 }}>
              <Text variant="bodyS" color={colors.error} center>
                {errorMessage(messages.error)}
              </Text>
              <LinkText onPress={() => messages.refetch()}>Thử lại</LinkText>
            </View>
          ) : (
            <Text variant="bodyS" color={colors.textSecondary} center style={{ marginTop: 24 }}>
              Gửi tin nhắn để hỏi cửa hàng về đơn hàng của bạn.
            </Text>
          )
        }
        renderItem={({ item, index }) => {
          const mine = item.sender === 'buyer';
          const showDay = index === 0 || dayLabel(data[index - 1].createdAt) !== dayLabel(item.createdAt);
          return (
            <View>
              {showDay && (
                <View style={s.day}>
                  <Text variant="caption" color={colors.textSecondary}>
                    {dayLabel(item.createdAt)}
                  </Text>
                </View>
              )}
              <View style={[s.bubbleWrap, mine && { alignItems: 'flex-end' }]}>
                <View style={[s.bubble, mine ? s.mine : s.theirs, !!item.image && { padding: 4 }]}>
                  {!!item.image && <Image source={{ uri: imageUrl(item.image) }} style={s.photo} />}
                  {!!item.text && (
                    <Text variant="bodyS" color={mine ? colors.onPrimary : colors.text} style={item.image ? { padding: 8 } : undefined}>
                      {item.text}
                    </Text>
                  )}
                </View>
                <Text variant="caption" color={colors.textTertiary}>
                  {timeVN(item.createdAt)}
                </Text>
              </View>
            </View>
          );
        }}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.quick} keyboardShouldPersistTaps="handled">
        {QUICK.map((q) => (
          <Chip key={q} label={q} onPress={() => !send.isPending && send.mutate({ text: q })} />
        ))}
      </ScrollView>
      <Row gap={10} style={[s.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <IconButton icon={Camera} size={22} color={uploading ? colors.textTertiary : colors.textSecondary} onPress={uploading ? undefined : sendPhoto} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Nhập tin nhắn…"
          placeholderTextColor={colors.textTertiary}
          style={s.input}
          multiline
          maxLength={1000}
        />
        <Pressable onPress={sendText} disabled={!text.trim()} style={[s.send, !text.trim() && { backgroundColor: colors.border }]}>
          <SendHorizontal size={20} color={colors.onPrimary} />
        </Pressable>
      </Row>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  header: { paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  list: { padding: 16, gap: 10, flexGrow: 1 },
  orderCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, marginBottom: 8, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  orderThumb: { width: 44, height: 44, borderRadius: radius.sm },
  day: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.border, marginVertical: 6 },
  bubbleWrap: { gap: 2, alignItems: 'flex-start' },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  mine: { backgroundColor: colors.primary500, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 4 },
  photo: { width: 200, height: 200, borderRadius: 12 },
  quick: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  inputBar: { paddingHorizontal: 12, paddingTop: 8, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, maxHeight: 100, minHeight: 40, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: colors.bg, fontFamily: fonts.regular, fontSize: 14, color: colors.text },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary500, alignItems: 'center', justifyContent: 'center' },
});
