// B-26 Chọn khung giờ nhận
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Info } from 'lucide-react-native';
import { useCart } from '@/context/cart';
import { MediaImage } from '@/components/cards';
import { Button, Chip, Footer, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';
import { commonWindow, dayMonth, pickupSlots, slotPassed } from '@/utils/pickup';
import { useClock } from '@/hooks/useClock';

export default function PickupScreen() {
  useClock();
  const cart = useCart();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const store = cart.items[0]?.bag.store;
  const { start, end } = commonWindow(cart.items.map((i) => i.bag));
  const slots = useMemo(() => pickupSlots(start, end), [start, end]);

  const today = new Date();
  const tomorrow = new Date(Date.now() + 864e5);
  // Bags are listed for one day, so only one day is ever valid: tomorrow when the bags are tomorrow's or today is over.
  const bagsTomorrow = cart.items.some((i) => i.bag.pickupDay === 'tomorrow');
  const todayOver = slots.every((sl) => slotPassed(sl, today));
  const day = bagsTomorrow || todayOver ? 'tomorrow' : 'today';
  const disabled = (i: number) => day === 'today' && slotPassed(slots[i], today);
  const firstOpen = slots.findIndex((_, i) => !disabled(i));
  // Coming back to change the slot: start from the one already chosen.
  const [picked, setPicked] = useState(() => {
    const i = slots.findIndex((sl) => cart.checkout.slot?.endsWith(`, ${sl.label}`));
    return i < 0 ? undefined : i;
  });
  const index = picked !== undefined && !disabled(picked) ? picked : firstOpen;
  const slot = slots[index];

  const confirm = () => {
    if (!slot) return;
    cart.setCheckout({ slot: `${day === 'today' ? 'Hôm nay' : 'Ngày mai'}, ${slot.label}` });
    if (from === 'checkout') router.back();
    else router.push('/buyer/checkout');
  };

  return (
    <Screen
      padded={false}
      header={<TopAppBar title="Thời gian nhận" />}
      footer={
        <Footer style={s.footer}>
          <Button label={slot ? `Xác nhận ${slot.label}` : 'Hết khung giờ'} disabled={!slot} onPress={confirm} />
        </Footer>
      }
    >
      <ScrollView contentContainerStyle={s.body}>
        <Row gap={12} style={s.store}>
          <MediaImage uri={store?.logo} caption="Logo" style={s.logo} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium" numberOfLines={1}>
              {store?.name}
            </Text>
            <Text variant="caption" color={colors.textSecondary} numberOfLines={2}>
              {store?.address}
            </Text>
          </View>
        </Row>

        <View style={{ gap: 12 }}>
          <Text variant="h3">Ngày nhận</Text>
          <Row gap={8}>
            <DayChip label={`Hôm nay · ${dayMonth(today)}`} selected={day === 'today'} />
            <DayChip label={`Ngày mai · ${dayMonth(tomorrow)}`} selected={day === 'tomorrow'} />
          </Row>
        </View>

        <View style={{ gap: 12 }}>
          <Text variant="h3">Khung giờ còn trống</Text>
          <View style={s.grid}>
            {slots.map((sl, i) =>
              disabled(i) ? (
                <View key={sl.label} style={[s.slot, s.slotOff]}>
                  <Text variant="bodySMedium" color={colors.textTertiary}>
                    {sl.label} · Hết giờ
                  </Text>
                </View>
              ) : (
                <Chip key={sl.label} label={sl.label} selected={i === index} onPress={() => setPicked(i)} style={s.slot} />
              ),
            )}
          </View>
        </View>

        <Row gap={10} style={s.note}>
          <Info size={18} color={colors.accent500} style={{ marginTop: 1 }} />
          <Text variant="bodyS" color={colors.text} style={{ flex: 1 }}>
            Cửa hàng giữ túi tối đa 30 phút sau khung giờ đã chọn. Quá thời gian này túi sẽ được chuyển cho tình nguyện viên.
          </Text>
        </Row>
      </ScrollView>
    </Screen>
  );
}

/** The other day is always unavailable. */
function DayChip({ label, selected }: { label: string; selected: boolean }) {
  if (!selected) {
    return (
      <View style={[s.dayOff]}>
        <Text variant="bodySMedium" color={colors.textTertiary}>
          {label}
        </Text>
      </View>
    );
  }
  return <Chip label={label} selected />;
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 24 },
  store: { padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  logo: { width: 48, height: 48 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { justifyContent: 'center' },
  slotOff: { height: 38, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  dayOff: { height: 38, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  note: { padding: 14, borderRadius: radius.md, backgroundColor: colors.accent50, alignItems: 'flex-start' },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
