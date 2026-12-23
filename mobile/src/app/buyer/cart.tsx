// B-25 Giỏ hàng
import React from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Clock, Info, Leaf, Minus, Plus, ShoppingBag } from 'lucide-react-native';
import { imageUrl } from '@/api/client';
import { useCart } from '@/context/cart';
import { useCartSync } from '@/hooks/useCartSync';
import { MediaImage } from '@/components/cards';
import { Button, EmptyState, Footer, Input, LinkText, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius, shadow } from '@/theme';
import { km, money, num } from '@/utils/format';
import { exitFlow } from '@/utils/nav';
import { pickupConflict, pickupDayOf } from '@/utils/pickup';
import { useClock } from '@/hooks/useClock';

export default function CartScreen() {
  useClock();
  const cart = useCart();
  useCartSync();
  const conflict = pickupConflict(cart.items.map((i) => i.bag));
  const store = cart.items[0]?.bag.store;
  const kg = cart.items.reduce((t, i) => t + (i.bag.weightKg ?? 1) * i.qty, 0);

  const dec = (bagId: string, qty: number, title: string) => {
    if (qty > 1) return cart.setQty(bagId, qty - 1);
    Alert.alert('Xóa khỏi giỏ hàng?', title, [
      { text: 'Giữ lại', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: () => cart.remove(bagId) },
    ]);
  };

  if (!cart.items.length) {
    return (
      <Screen header={<TopAppBar title="Giỏ hàng" />}>
        <EmptyState icon={ShoppingBag} title="Giỏ hàng đang trống" message="Hãy chọn một túi bất ngờ để giải cứu đồ ăn ngon quanh bạn nhé!" style={{ flex: 1, justifyContent: 'center' }}>
          <Button label="Khám phá túi bất ngờ" onPress={() => exitFlow('/buyer/home')} style={{ marginTop: 16 }} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        padded={false}
        header={<TopAppBar title={`Giỏ hàng (${cart.count})`} />}
        footer={
          <Footer style={s.footer}>
            <Row between>
              <Text variant="bodyS" color={colors.textSecondary}>
                Tạm tính ({cart.count} túi)
              </Text>
              <Text variant="h3">{money(cart.subtotal)}</Text>
            </Row>
            <Button label="Chọn giờ nhận hàng" disabled={conflict} onPress={() => router.push('/buyer/pickup')} />
          </Footer>
        }
      >
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Row between>
            <Row gap={8} style={{ flexShrink: 1 }}>
              {store?.logo ? <Image source={{ uri: imageUrl(store.logo) }} style={s.logo} /> : <View style={s.logo} />}
              <Text variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
                {store?.name}
              </Text>
            </Row>
            <Text variant="caption" color={colors.textSecondary}>
              {km(cart.items[0]?.bag.distance)}
            </Text>
          </Row>

          {cart.items.map(({ bag, qty }) => (
            <View key={bag._id} style={s.item}>
              <MediaImage uri={bag.image} caption={`Ảnh: ${(bag.category ?? 'túi').toLowerCase()}`} style={s.thumb} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {store?.name}
                </Text>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {bag.title}
                </Text>
                <Row gap={4}>
                  <Clock size={14} color={colors.textSecondary} />
                  <Text variant="caption" color={colors.textSecondary}>
                    {bag.pickupStart} – {bag.pickupEnd} {pickupDayOf(bag) === 'tomorrow' ? 'ngày mai' : 'hôm nay'}
                  </Text>
                </Row>
                <Row between style={{ marginTop: 2 }}>
                  <Text variant="h3" color={colors.primary500}>
                    {money(bag.price)}
                  </Text>
                  <Row gap={10}>
                    <Pressable onPress={() => dec(bag._id, qty, bag.title)} hitSlop={6} style={s.stepMinus}>
                      <Minus size={16} color={colors.text} />
                    </Pressable>
                    <Text variant="bodyMedium" style={{ minWidth: 16, textAlign: 'center' }}>
                      {qty}
                    </Text>
                    <Pressable
                      onPress={() => cart.setQty(bag._id, qty + 1)}
                      disabled={qty >= bag.quantity}
                      hitSlop={6}
                      style={[s.stepPlus, qty >= bag.quantity && { backgroundColor: colors.border }]}
                    >
                      <Plus size={16} color={colors.onPrimary} />
                    </Pressable>
                  </Row>
                </Row>
              </View>
            </View>
          ))}

          {conflict && (
            <Row gap={10} style={s.conflict}>
              <Info size={18} color={colors.accent500} style={{ marginTop: 1 }} />
              <Text variant="bodyS" style={{ flex: 1 }}>
                Các túi trong giỏ không có giờ nhận chung. Hãy bỏ bớt túi và đặt thành từng đơn riêng.
              </Text>
            </Row>
          )}

          {store && (
            <LinkText onPress={() => router.push({ pathname: '/buyer/store/[id]', params: { id: store._id } })}>+ Thêm túi khác từ cửa hàng này</LinkText>
          )}

          <Input
            label="Ghi chú cho cửa hàng"
            placeholder="Nhập ghi chú (không bắt buộc)"
            value={cart.checkout.note}
            onChangeText={(note) => cart.setCheckout({ note })}
            maxLength={200}
          />

          <Row gap={12} style={s.impact}>
            <Leaf size={20} color={colors.primary500} />
            <Text variant="bodySMedium" color={colors.primary700} style={{ flex: 1 }}>
              Đơn này giúp cứu khoảng {num(kg)} kg đồ ăn khỏi bị bỏ phí
            </Text>
          </Row>
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  logo: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.primary50 },
  item: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.card },
  thumb: { width: 88, height: 88 },
  stepMinus: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  stepPlus: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary500, alignItems: 'center', justifyContent: 'center' },
  impact: { padding: 14, borderRadius: radius.md, backgroundColor: colors.primary50 },
  conflict: { padding: 14, borderRadius: radius.md, backgroundColor: colors.accent50, alignItems: 'flex-start' },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
