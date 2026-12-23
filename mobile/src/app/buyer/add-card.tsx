// B-29 Thêm thẻ (demo: only brand + last 4 digits reach the server, CVV is never sent)
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { Lock } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { User } from '@/api/types';
import { useAuth } from '@/context/auth';
import { useCart } from '@/context/cart';
import { Button, Checkbox, Footer, Input, Row, Screen, Text, TopAppBar } from '@/components/ui';
import { brand, colors, fonts, radius } from '@/theme';

const digitsOf = (s: string) => s.replace(/\D/g, '');
const groupCard = (s: string) => digitsOf(s).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
const brandOf = (d: string) => (d.startsWith('4') ? 'Visa' : /^5[1-5]/.test(d) ? 'Mastercard' : 'Thẻ');

/** Luhn checksum, so typos are caught before saving. */
function luhn(d: string) {
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

function expiryError(v: string) {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return 'Nhập theo dạng MM/YY';
  const month = Number(m[1]);
  if (month < 1 || month > 12) return 'Tháng không hợp lệ';
  const end = new Date(2000 + Number(m[2]), month, 1); // first day after the expiry month
  return end <= new Date() ? 'Thẻ đã hết hạn' : undefined;
}

export default function AddCard() {
  const { setUser } = useAuth();
  const { setCheckout } = useCart();
  const [number, setNumber] = useState('');
  const [holder, setHolder] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [save, setSave] = useState(true);
  const [tried, setTried] = useState(false);

  const digits = digitsOf(number);
  const errors = {
    number: digits.length < 13 || !luhn(digits) ? 'Số thẻ không hợp lệ' : undefined,
    holder: holder.trim() ? undefined : 'Vui lòng nhập tên chủ thẻ',
    expiry: expiryError(expiry),
    cvv: /^\d{3,4}$/.test(cvv) ? undefined : 'CVV gồm 3–4 số',
  };
  const valid = !Object.values(errors).some(Boolean);

  const saveCard = useMutation({
    mutationFn: async () => (await api.post<{ user: User }>('/users/me/cards', { brand: brandOf(digits), last4: digits.slice(-4), holder: holder.trim() })).data.user,
    onSuccess: (user) => {
      setUser(user);
      const card = user.cards[user.cards.length - 1];
      setCheckout({ payment: `card:${card._id}` });
    },
    onError: (e) => Alert.alert('Không lưu được thẻ', errorMessage(e)),
  });

  const submit = () => {
    setTried(true);
    if (!valid) return;
    if (save) return saveCard.mutate(undefined, { onSuccess: () => router.back() });
    setCheckout({ payment: `card:temp:${digits.slice(-4)}` });
    router.back();
  };

  const onExpiry = (v: string) => {
    const d = digitsOf(v).slice(0, 4);
    setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        padded={false}
        header={<TopAppBar title="Thêm thẻ mới" />}
        footer={
          <Footer>
            <Button label="Lưu thẻ" onPress={submit} loading={saveCard.isPending} />
          </Footer>
        }
      >
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.card}>
            <View style={s.cardDeco} />
            <Row between>
              <View style={s.chip} />
              <Text style={s.brand} color={colors.onPrimary}>
                {brandOf(digits).toUpperCase()}
              </Text>
            </Row>
            <Text style={s.cardNumber} color={colors.onPrimary}>
              •••• •••• •••• {digits.slice(-4).padStart(4, '•')}
            </Text>
            <Row between>
              <View>
                <Text variant="caption" color={colors.onPrimary} style={s.dim}>
                  CHỦ THẺ
                </Text>
                <Text variant="bodySMedium" color={colors.onPrimary} numberOfLines={1}>
                  {holder.trim().toUpperCase() || 'HỌ VÀ TÊN'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="caption" color={colors.onPrimary} style={s.dim}>
                  HẾT HẠN
                </Text>
                <Text variant="bodySMedium" color={colors.onPrimary}>
                  {expiry || 'MM/YY'}
                </Text>
              </View>
            </Row>
          </View>

          <Input
            label="Số thẻ"
            placeholder="0000 0000 0000 0000"
            keyboardType="number-pad"
            value={number}
            onChangeText={(v) => setNumber(groupCard(v))}
            error={tried ? errors.number : undefined}
          />
          <Input
            label="Tên chủ thẻ"
            placeholder="NGUYEN VAN A"
            autoCapitalize="characters"
            value={holder}
            onChangeText={setHolder}
            error={tried ? errors.holder : undefined}
          />
          <Row gap={12} style={{ alignItems: 'flex-start' }}>
            <Input
              label="Ngày hết hạn"
              placeholder="MM/YY"
              keyboardType="number-pad"
              value={expiry}
              onChangeText={onExpiry}
              containerStyle={{ flex: 1 }}
              error={tried ? errors.expiry : undefined}
            />
            <Input
              label="CVV"
              placeholder="•••"
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              value={cvv}
              onChangeText={(v) => setCvv(digitsOf(v))}
              containerStyle={{ flex: 1 }}
              error={tried ? errors.cvv : undefined}
            />
          </Row>
          <Pressable onPress={() => setSave(!save)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Checkbox checked={save} onPress={() => setSave(!save)} />
            <Text variant="bodyS">Lưu thẻ cho những lần thanh toán sau</Text>
          </Pressable>
          <Row gap={6} style={{ justifyContent: 'center' }}>
            <Lock size={14} color={colors.textTertiary} />
            <Text variant="caption" color={colors.textTertiary}>
              Chỉ 4 số cuối được lưu. FoodSave không lưu CVV.
            </Text>
          </Row>
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  card: { height: 196, padding: 20, borderRadius: radius.xl, backgroundColor: colors.primary500, justifyContent: 'space-between', overflow: 'hidden' },
  cardDeco: { position: 'absolute', right: -60, top: -40, width: 220, height: 220, borderRadius: 110, backgroundColor: colors.primary700, opacity: 0.5 },
  chip: { width: 40, height: 30, borderRadius: 6, backgroundColor: brand.cardChip },
  brand: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, fontStyle: 'italic' },
  cardNumber: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: 2 },
  dim: { opacity: 0.8 },
});
