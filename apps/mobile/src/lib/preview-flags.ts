/**
 * Preview-only switches for the UI harness (`scripts/ui-preview`): `?drawer=left`, `?panel=open`, `?menu=open`,
 * `?dialog=confirm|steps`. They only work in a build made against the harness' fake backend, never in production.
 */
const IS_PREVIEW = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').includes('preview.invalid');

export function previewFlag(name: string, value: string): boolean {
  if (!IS_PREVIEW || typeof window === 'undefined') return false;
  return new RegExp(`[?&]${name}=${value}(&|$)`).test(window.location?.search ?? '');
}
