// B-28 Phương thức thanh toán
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/context/auth';
import { useCart } from '@/context/cart';
import { PaymentBadge, paymentInfo } from '@/components/payment';
import { Button, Footer, Radio, Screen, Text, TopAppBar } from '@/components/ui';
import { colors, radius } from '@/theme';

export default function PaymentScreen() {
  const { user } = useAuth();
  const { checkout, setCheckout } = useCart();
  const [method, setMethod] = useState(checkout.payment);
  // B-29 sets the new card on the checkout; an unconfirmed choice here survives if no card was added.
  useEffect(() => setMethod(checkout.payment), [checkout.payment]);

  const cards = user?.cards ?? [];
  const groups: { title: string; methods: string[] }[] = [
    { title: 'Ví điện tử', methods: ['momo', 'zalopay'] },
    {
      title: 'Thẻ & ngân hàng',
      methods: [...cards.map((c) => `card:${c._id}`), ...(checkout.payment.startsWith('card:temp:') ? [checkout.payment] : []), 'qr'],
    },
    { title: 'Khác', methods: ['cash'] },
  ];

  return (
    <Screen
      padded={false}
      header={<TopAppBar title="Thanh toán" />}
      footer={
        <Footer style={s.footer}>
          <Button
            label="Xác nhận"
            onPress={() => {
              setCheckout({ payment: method });
              router.back();
            }}
          />
        </Footer>
      }
    >
      <ScrollView contentContainerStyle={s.body}>
        {groups.map((g) => (
          <View key={g.title} style={{ gap: 8 }}>
            <Text variant="bodySMedium" color={colors.textSecondary}>
              {g.title}
            </Text>
            {g.methods.map((m) => {
              const info = paymentInfo(m, user);
              const on = m === method;
              return (
                <Pressable key={m} onPress={() => setMethod(m)} style={[s.option, on && s.optionOn]}>
                  <PaymentBadge info={info} />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMedium">{info.label}</Text>
                    {!!info.sub && (
                      <Text variant="caption" color={colors.textSecondary}>
                        {info.sub}
                      </Text>
                    )}
                  </View>
                  <Radio checked={on} />
                </Pressable>
              );
            })}
          </View>
        ))}
        <Button label="+ Thêm thẻ mới" variant="secondary" onPress={() => router.push('/buyer/add-card')} />
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  optionOn: { borderColor: colors.primary500, backgroundColor: colors.primary50 },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
