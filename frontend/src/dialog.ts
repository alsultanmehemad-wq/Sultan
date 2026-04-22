import { Alert, Platform } from 'react-native';

/** Cross-platform confirm. On web, Alert.alert button callbacks don't fire, so use window.confirm. */
export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
  confirmLabel: string = 'تأكيد',
  destructive: boolean = false,
) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: 'إلغاء', style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

/** Cross-platform info alert with optional onDismiss callback that actually fires on web. */
export function notify(title: string, message?: string, onDismiss?: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(message ? `${title}\n${message}` : title);
    }
    onDismiss?.();
    return;
  }
  Alert.alert(title, message, [{ text: 'موافق', onPress: onDismiss }]);
}
