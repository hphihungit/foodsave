import { Alert, Linking } from 'react-native';
import { router } from 'expo-router';

/** Opens the dialer. */
export function callPhone(phone?: string) {
  Linking.openURL(`tel:${phone?.replace(/\s/g, '')}`).catch(() => Alert.alert('Không gọi được', `Hãy gọi số ${phone} bằng điện thoại khác.`));
}

/**
 * Leaves a finished flow (checkout, pickup): closes every pushed buyer screen so Back
 * can't return to an empty checkout, then opens `href` (a tab or a screen on top of the tabs).
 */
export function exitFlow(href: Parameters<typeof router.navigate>[0]) {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href);
}
