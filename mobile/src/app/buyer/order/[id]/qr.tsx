// B-37 Mã QR nhận hàng
import React, { useEffect } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import { Clock, X } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Order } from '@/api/types';
import { Button, Footer, IconButton, LinkText, Loading, Row, Screen, Text } from '@/components/ui';
import { colors, fonts, radius } from '@/theme';
import { isUpcoming, qrPayload, slotLabel, slotRange, spacedCode } from '@/utils/orders';
import { useClock } from '@/hooks/useClock';

/** "Còn 18 phút đến giờ nhận" / "Đang trong giờ nhận" / "Đã quá giờ nhận". */
function countdown(o: Order, now: number) {
  const slot = slotRange(o);
  if (!slot) return undefined;
  const diff = Math.ceil((slot.start.getTime() - now) / 60000);
  if (diff > 60) return `Còn ${Math.floor(diff / 60)} giờ ${diff % 60} phút đến giờ nhận`;
  if (diff > 0) return `Còn ${diff} phút đến giờ nhận`;
  return now < slot.end.getTime() ? 'Đang trong giờ nhận' : 'Đã quá giờ nhận, hãy liên hệ cửa hàng';
}

export default function PickupQr() {
  useClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();

  const { data: order, isLoading, error } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
    // Poll so the screen moves on by itself when the store scans the code.
    refetchInterval: 4000,
  });
  const done = () => {
    // Points, impact and notifications changed along with the order.
    for (const key of ['orders', 'impact', 'notifications', 'store']) qc.invalidateQueries({ queryKey: [key] });
    router.replace({ pathname: '/buyer/order/[id]/picked-up', params: { id } });
  };
  useEffect(() => {
    if (order?.status === 'completed') done();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.status]);

  // Demo without a second phone: confirm the pickup from the buyer side.
  const simulate = useMutation({
    mutationFn: async () => (await api.post<Order>(`/orders/${id}/complete`)).data,
    // Put the completed order in the cache B-37b reads; the effect above then moves on.
    onSuccess: async (completed) => {
      await qc.cancelQueries({ queryKey: ['order', id] }); // a poll in flight could still say "pending"
      qc.setQueryData(['order', id], completed);
    },
    onError: (e) => Alert.alert('Không xác nhận được', errorMessage(e)),
  });

  const close = () => (router.canGoBack() ? router.back() : router.replace('/buyer/orders'));

  if (isLoading) return <Loading style={{ backgroundColor: colors.primary500 }} />;

  return (
    <Screen
      bg={colors.primary500}
      padded={false}
      footer={
        order && isUpcoming(order) ? (
          <Footer>
            <Button label="Chỉ đường đến cửa hàng" variant="secondary" onPress={() => router.push({ pathname: '/buyer/order/[id]/directions', params: { id } })} />
          </Footer>
        ) : undefined
      }
    >
      <Row gap={8} style={s.bar}>
        <IconButton icon={X} color={colors.onPrimary} bg="rgba(255,255,255,0.2)" onPress={close} />
        <Text variant="h3" color={colors.onPrimary}>
          Mã nhận hàng
        </Text>
      </Row>
      <ScrollView contentContainerStyle={s.body}>
        {!order ? (
          <Text color={colors.onPrimary}>{errorMessage(error)}</Text>
        ) : !isUpcoming(order) ? (
          <View style={s.ticket}>
            <Text variant="h3" center>
              {order.status === 'cancelled' ? 'Đơn hàng đã bị hủy' : 'Đơn hàng đã hoàn thành'}
            </Text>
            <Text variant="bodyS" color={colors.textSecondary} center>
              Mã QR chỉ dùng được cho đơn đang chờ nhận.
            </Text>
          </View>
        ) : (
          <>
            <View style={s.ticket}>
              <Text variant="h3" center>
                {order.store.name}
              </Text>
              <Text variant="bodyS" color={colors.textSecondary} center>
                Đơn #{order.code} · {order.qty} túi bất ngờ
              </Text>
              <View style={s.qr}>
                <QRCode value={qrPayload(order)} size={200} color={colors.text} backgroundColor={colors.surface} />
              </View>
              <Text style={s.code} center>
                {spacedCode(order.pickupCode)}
              </Text>
              <View style={s.divider} />
              <Line label="Thời gian nhận" value={slotLabel(order)} />
              <Line label="Địa chỉ" value={order.store.address ?? ''} />
              {!!countdown(order, Date.now()) && (
                <Row gap={6} style={s.pill}>
                  <Clock size={14} color={colors.accent500} />
                  <Text variant="captionMedium" color={colors.accent500}>
                    {countdown(order, Date.now())}
                  </Text>
                </Row>
              )}
            </View>
            <Text variant="caption" color={colors.onPrimary} center style={{ opacity: 0.9 }}>
              Tăng độ sáng màn hình để nhân viên quét mã nhanh hơn
            </Text>
            <View style={{ alignItems: 'center' }}>
              <LinkText variant="caption" color={colors.onPrimary} onPress={() => !simulate.isPending && simulate.mutate()}>
                {simulate.isPending ? 'Đang xác nhận…' : 'Mô phỏng: cửa hàng đã quét mã'}
              </LinkText>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Row between gap={12} style={{ alignSelf: 'stretch' }}>
      <Text variant="bodyS" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodySMedium" numberOfLines={2} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </Row>
  );
}

const s = StyleSheet.create({
  bar: { paddingHorizontal: 16, height: 56 },
  body: { padding: 20, gap: 16 },
  ticket: { padding: 20, gap: 8, borderRadius: radius.xl, backgroundColor: colors.surface, alignItems: 'center' },
  qr: { padding: 8, marginVertical: 8 },
  code: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, letterSpacing: 4, color: colors.text },
  divider: { alignSelf: 'stretch', height: 1, backgroundColor: colors.border, marginVertical: 4 },
  pill: { marginTop: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.accent50 },
});
