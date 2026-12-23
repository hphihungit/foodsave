import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function Layout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      {/* A payment in progress can't be swiped away. */}
      <Stack.Screen name="paying" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
