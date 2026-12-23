// B-32 Đang xử lý thanh toán (simulated e-wallet / card / QR payment)
import React, { useEffect, useRef } from 'react';
import { Animated, BackHandler, Easing, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useAuth } from '@/context/auth';
import { useCart } from '@/context/cart';
import { usePlaceOrder } from '@/hooks/usePlaceOrder';
import { paymentInfo } from '@/components/payment';
import { LinkText, Row, Screen, Text } from '@/components/ui';
import { colors, radius } from '@/theme';
import { money } from '@/utils/format';

/** How long the fake gateway "processes" before the order is placed. */
const PROCESSING_MS = 2500;

export default function Paying() {
  const { user } = useAuth();
  const cart = useCart();
  // Total the buyer agreed to in B-27.
  const total = Number(useLocalSearchParams<{ total: string }>().total);
  const place = usePlaceOrder();
  const pay = paymentInfo(cart.checkout.payment, user);

  const spin = useRef(new Animated.Value(0)).current;
  const done = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    timer.current = setTimeout(() => {
      if (done.current) return;
      done.current = true;
      place.mutate(total, { onError: () => router.back() });
    }, PROCESSING_MS);
    return () => {
      loop.stop();
      clearTimeout(timer.current);
    };
    // Runs once per visit; `place` is stable enough for a single fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Android back button (iOS swipe is disabled in the layout).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  /** Demo of B-34: the gateway "fails" before any order is created. */
  const simulateFailure = () => {
    if (done.current) return;
    done.current = true;
    clearTimeout(timer.current);
    router.replace({ pathname: '/buyer/payment-failed', params: { total: String(total) } });
  };

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Screen bg={colors.surface} contentStyle={s.body}>
      <View style={s.ring}>
        <Animated.View style={[s.arc, { transform: [{ rotate }] }]} />
      </View>
      <Text variant="h2" center>
        Đang xử lý thanh toán
      </Text>
      <Text variant="bodyS" color={colors.textSecondary} center>
        Vui lòng không tắt ứng dụng trong lúc FoodSave xác nhận giao dịch với {pay.label}.
      </Text>
      <Row gap={6} style={s.secure}>
        <Lock size={14} color={colors.textSecondary} />
        <Text variant="caption" color={colors.textSecondary}>
          Kết nối bảo mật · {money(total)}
        </Text>
      </Row>
      <View style={s.demo}>
        <LinkText variant="caption" color={colors.textTertiary} onPress={simulateFailure}>
          Mô phỏng giao dịch thất bại
        </LinkText>
      </View>
    </Screen>
  );
}

const SIZE = 96;
const s = StyleSheet.create({
  body: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32 },
  ring: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 8, borderColor: colors.primary50, marginBottom: 24 },
  arc: {
    position: 'absolute',
    top: -8,
    left: -8,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 8,
    borderColor: 'transparent',
    borderTopColor: colors.primary500,
    borderRightColor: colors.primary500,
  },
  secure: { marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.bg },
  demo: { position: 'absolute', bottom: 24 },
});
