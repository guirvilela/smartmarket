import { Redirect } from 'expo-router';

/** Placeholder route behind the central tab button; the real scanner is the /scan modal. */
export default function ScanTabRoute() {
  return <Redirect href="/scan" />;
}
