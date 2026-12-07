import { Redirect } from 'expo-router';

/**
 * Placeholder behind the central tab button. The tab press is intercepted in the layout, so this only
 * renders when the route is reached directly; it forwards to the scanner modal.
 */
export default function ScanTabRoute() {
  return <Redirect href="/scanner" />;
}
