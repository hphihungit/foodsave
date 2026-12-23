// B-34 Thanh toán thất bại (simulated: no order was created, nothing was charged)
import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useAuth } from '@/context/auth';
import { useCart } from '@/context/cart';
import { paymentInfo } from '@/components/payment';
import { Button, Footer, LinkText, Row, Screen, Text } from '@/components/ui';
import { colors, radius } from '@/theme';
import { dateVN, money, timeVN } from '@/utils/format';

const SUPPORT_EMAIL = 'hotro@foodsave.vn';

export default function PaymentFailed() {
  const { total } = useLocalSearchParams<{ total: string }>();
  const { user } = useAuth();
  const { checkout } = useCart();
  const pay = paymentInfo(checkout.payment, user);
  const [at] = useState(() => new Date().toISOString());

  return (
    <Screen
      bg={colors.surface}
      padded={false}
      footer={
        <Footer>
          <Button label="Thử lại" onPress={() => router.replace({ pathname: '/buyer/paying', params: { total } })} />
          <Button label="Đổi phương thức thanh toán" variant="secondary" onPress={() => router.replace('/buyer/payment')} />
          <Row gap={4} style={{ justifyContent: 'center' }}>
            <Text variant="bodyS" color={colors.textSecondary}>
              Cần hỗ trợ?
            </Text>
            <LinkText variant="bodyS" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})}>
              Liên hệ FoodSave
            </LinkText>
          </Row>
        </Footer>
      }
    >
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.halo}>
          <View style={s.icon}>
            <X size={44} color={colors.onPrimary} strokeWidth={3} />
          </View>
        </View>
        <Text variant="h1" center>
          Thanh toán chưa thành công
        </Text>
        <Text variant="bodyS" color={colors.textSecondary} center>
          Giao dịch qua {pay.label} bị gián đoạn và bạn chưa bị trừ tiền. Giỏ hàng vẫn còn nguyên.
        </Text>
        <Row gap={6} style={s.hold}>
          <Text variant="bodySMedium" color={colors.accent500}>
            Túi chưa được giữ chỗ, hãy thử lại sớm nhé!
          </Text>
        </Row>

        <View style={s.card}>
          <Line label="Mã lỗi" value={pay.errorCode || 'PAYMENT_FAILED'} />
          <Line label="Số tiền" value={money(Number(total))} />
          <Line label="Thời gian" value={`${dateVN(at)}, ${timeVN(at)}`} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Row between>
      <Text variant="bodyS" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodySMedium">{value}</Text>
    </Row>
  );
}

const s = StyleSheet.create({
  body: { padding: 20, paddingTop: 40, gap: 16 },
  halo: { alignSelf: 'center', width: 140, height: 140, borderRadius: 70, backgroundColor: colors.errorBg, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  icon: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center' },
  hold: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.accent50 },
  card: { padding: 16, gap: 10, borderRadius: radius.lg, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
});
