/**
 * Web OAuth / magic-link return address. The web app can be hosted under a sub-path (GitHub Pages: /turnin/app), which Expo exposes
 * at build time as `process.env.EXPO_BASE_URL`; `Linking.createURL` ignores it and would drop the sub-path.
 */
export function webAuthRedirect(origin: string, baseUrl?: string | null): string {
  const base = (baseUrl ?? '').trim().replace(/\/+$/, '');
  return `${origin.replace(/\/+$/, '')}${base && !base.startsWith('/') ? '/' + base : base}/auth-callback`;
}
