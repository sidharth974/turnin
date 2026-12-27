import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { FAKE_ANON_KEY, FAKE_URL } from './session.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PREVIEW_DIR = path.resolve(here, '..');
export const REPO = path.resolve(PREVIEW_DIR, '../..');
export const MOBILE = path.join(REPO, 'apps/mobile');
export const DIST = path.join(MOBILE, 'dist-preview');
const CACHE = path.join(PREVIEW_DIR, '.cache');

function newestMtime(dir, skip = new Set(['node_modules', '__tests__'])) {
  let max = 0;
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = path.join(dir, name); const st = statSync(full);
    max = Math.max(max, st.isDirectory() ? newestMtime(full, skip) : st.mtimeMs);
  }
  return max;
}

/** Export the web app against the fake backend URL into apps/mobile/dist-preview (never touches dist/). */
export function ensureWebExport({ rebuild = false, log = console.log } = {}) {
  const index = path.join(DIST, 'index.html');
  const stale = !existsSync(index) || statSync(index).mtimeMs < Math.max(newestMtime(path.join(MOBILE, 'src')), statSync(path.join(MOBILE, 'app.json')).mtimeMs);
  if (!rebuild && !stale) { log('web export is up to date (apps/mobile/dist-preview)'); return; }
  log('building web export into apps/mobile/dist-preview (fake backend URL) ...');
  const r = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist-preview'], {
    cwd: MOBILE, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
    env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: FAKE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY: FAKE_ANON_KEY, CI: '1', EXPO_NO_TELEMETRY: '1' },
  });
  if (r.status !== 0) { console.error(r.stdout, r.stderr); throw new Error('expo export failed'); }
  log('export done');
}

/** Bundle the typed TS fixtures with esbuild (from apps/mobile/node_modules) and import them. */
export async function loadFixtures() {
  const req = createRequire(path.join(MOBILE, 'package.json'));
  const esbuild = req('esbuild');
  mkdirSync(CACHE, { recursive: true });
  const out = path.join(CACHE, `fixtures-${Date.now()}.mjs`);
  await esbuild.build({ entryPoints: [path.join(PREVIEW_DIR, 'fixtures/index.ts')], bundle: true, format: 'esm', platform: 'node', target: 'node20', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href);
}
