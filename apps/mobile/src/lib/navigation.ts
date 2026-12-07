import { router } from 'expo-router';

/**
 * Leaves the current screen. When there is history, pops it; when the screen was the first one opened
 * (deep link, reload in development, notification), falls back to the Início tab instead of letting
 * "GO_BACK was not handled" happen.
 */
export function goBackOrHome(): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

/** Back to the Início tab from anywhere: pops everything above the tabs, then selects the first tab. */
export function goHome(): void {
  if (router.canDismiss()) {
    router.dismissAll();
  }
  router.navigate('/');
}
