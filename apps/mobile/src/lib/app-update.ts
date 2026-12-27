import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { isNewerVersion } from '@/lib/version';

const REPO = 'sidharth974/turnin';
const PAGE = 'https://sidharth974.github.io/turnin/download.html';
const SNOOZE_KEY = 'turnin.apk_update_snooze';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const FILE_PREFIX = 'turnin-update-';

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'available'; tag: string; version: string; url: string; size: number }
  | { kind: 'downloading'; tag: string; version: string; pct: number }
  | { kind: 'ready'; tag: string; version: string; uri: string }
  | { kind: 'error'; tag: string; version: string; message: string };

let state: UpdateState = { kind: 'idle' };
const listeners = new Set<() => void>();
const set = (s: UpdateState) => {
  state = s;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useUpdateState = () => useSyncExternalStore(subscribe, () => state);

const apkPath = (tag: string) => `${FileSystem.cacheDirectory}${FILE_PREFIX}${tag.replace(/[^\w.-]/g, '_')}.apk`;
let release: { tag: string; url: string; size: number } | null = null;
let download: FileSystem.DownloadResumable | null = null;

/** Remove APKs left over from older updates. */
async function cleanOld(keep?: string) {
  try {
    const dir = FileSystem.cacheDirectory!;
    for (const f of await FileSystem.readDirectoryAsync(dir)) {
      if (f.startsWith(FILE_PREFIX) && (!keep || !keep.endsWith(f))) await FileSystem.deleteAsync(dir + f, { idempotent: true });
    }
  } catch {
    // Best effort.
  }
}

/** Opens Android's installer on the downloaded file. Android always asks the user to confirm. */
export async function installUpdate() {
  if (state.kind !== 'ready') return;
  const s = state;
  try {
    const content = await FileSystem.getContentUriAsync(s.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: content,
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      type: 'application/vnd.android.package-archive',
    });
  } catch {
    set({ kind: 'error', tag: s.tag, version: s.version, message: "Couldn't open the installer." });
  }
}

export async function startUpdate() {
  if (state.kind !== 'available' && state.kind !== 'error') return;
  const r = release;
  if (!r) return;
  const version = r.tag.replace(/^v/i, '');
  const uri = apkPath(r.tag);
  set({ kind: 'downloading', tag: r.tag, version, pct: 0 });
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
    download = FileSystem.createDownloadResumable(r.url, uri, {}, (p) => {
      const total = p.totalBytesExpectedToWrite || r.size;
      if (total > 0 && state.kind === 'downloading') set({ kind: 'downloading', tag: r.tag, version, pct: Math.min(0.99, p.totalBytesWritten / total) });
    });
    const res = await download.downloadAsync();
    download = null;
    if (!res || res.status !== 200) throw new Error('download failed');
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || (r.size > 0 && 'size' in info && info.size !== r.size)) throw new Error('incomplete download');
    set({ kind: 'ready', tag: r.tag, version, uri });
    await installUpdate();
  } catch {
    download = null;
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    set({ kind: 'error', tag: r.tag, version, message: "The download didn't finish. Check your connection and try again." });
  }
}

export function dismissUpdate() {
  if (state.kind === 'downloading') return;
  const tag = 'tag' in state ? state.tag : null;
  if (tag) void AsyncStorage.setItem(SNOOZE_KEY, `${tag}|${Date.now() + SNOOZE_MS}`);
  set({ kind: 'idle' });
}

export const openDownloadPage = () => void Linking.openURL(release?.url ?? PAGE);

type Found = { tag: string; url: string; size: number };

/** Latest release via the GitHub API; falls back to the public releases feed (the API is rate-limited per IP). */
async function fetchLatestRelease(): Promise<Found | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (res.ok) {
      const rel = (await res.json()) as { tag_name?: string; assets?: { name: string; size: number; browser_download_url: string }[] };
      const asset = rel.assets?.find((a) => a.name.endsWith('.apk'));
      if (rel.tag_name && asset) return { tag: rel.tag_name, url: asset.browser_download_url, size: asset.size };
      return null;
    }
  } catch {
    // fall through to the feed
  }
  try {
    const res = await fetch(`https://github.com/${REPO}/releases.atom`);
    if (!res.ok) return null;
    const m = /releases\/tag\/([^"<]+)"/.exec(await res.text());
    if (!m) return null;
    const tag = decodeURIComponent(m[1]);
    return { tag, url: `https://github.com/${REPO}/releases/download/${tag}/turnin.apk`, size: 0 };
  } catch {
    return null;
  }
}

export type UpdateCheck = 'available' | 'up-to-date' | 'error' | 'busy';

/**
 * Checks the latest GitHub release and, if it is newer than the installed version, puts the banner into 'available'
 * (or 'ready' when the APK is already downloaded). `force` ignores the "Later" snooze (used by the manual button).
 */
export async function checkForApkUpdate(force = false): Promise<UpdateCheck> {
  if (Platform.OS !== 'android') return 'up-to-date';
  const current = Constants.expoConfig?.version;
  if (!current) return 'error';
  if (state.kind !== 'idle') return state.kind === 'downloading' ? 'busy' : 'available';
  const rel = await fetchLatestRelease();
  if (!rel) return 'error';
  if (!isNewerVersion(rel.tag, current)) {
    void cleanOld();
    return 'up-to-date';
  }
  if (!force) {
    const snoozed = await AsyncStorage.getItem(SNOOZE_KEY).catch(() => null);
    if (snoozed) {
      const [v, until] = snoozed.split('|');
      if (v === rel.tag && Number(until) > Date.now()) return 'available';
    }
  }
  release = rel;
  const version = rel.tag.replace(/^v/i, '');
  const uri = apkPath(rel.tag);
  void cleanOld(uri);
  const have = await FileSystem.getInfoAsync(uri).catch(() => null);
  if (state.kind !== 'idle') return 'available';
  if (have && have.exists && rel.size > 0 && 'size' in have && have.size === rel.size) set({ kind: 'ready', tag: rel.tag, version, uri });
  else set({ kind: 'available', tag: rel.tag, version, url: rel.url, size: rel.size });
  return 'available';
}

/**
 * Native changes (icon, native modules, permissions) can't ship over the air, so the Android app checks the
 * latest GitHub release, downloads the new APK in the app, and opens Android's installer (one confirm tap).
 * Checks at launch, whenever the app returns to the foreground, and every 30 minutes while it stays open.
 */
export function useApkUpdatePrompt() {
  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android') return;
    const check = () => void checkForApkUpdate();
    const t = setTimeout(check, 3000);
    const every = setInterval(check, 30 * 60 * 1000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') check();
    });
    return () => {
      clearTimeout(t);
      clearInterval(every);
      sub.remove();
    };
  }, []);
}
