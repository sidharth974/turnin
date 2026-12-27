import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { createBackend } from './backend.mjs';
import { FAKE_URL, STORAGE_KEY } from './session.mjs';

const SCRATCH_MODULES = '/private/tmp/claude-502/s/402026664366/scratchpad/node_modules';
const CHROME_DEFAULT = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export function loadPuppeteer(previewDir) {
  const tried = [];
  for (const base of [process.env.PUPPETEER_CORE_PATH, path.join(previewDir, 'node_modules'), SCRATCH_MODULES].filter(Boolean)) {
    try { return createRequire(path.join(base, 'x.js'))('puppeteer-core'); } catch { tried.push(base); }
  }
  try { return createRequire(import.meta.url)('puppeteer-core'); } catch { /* fallthrough */ }
  throw new Error(`puppeteer-core not found. Run: (cd scripts/ui-preview && npm i puppeteer-core --no-save --prefix .) or set PUPPETEER_CORE_PATH to a node_modules dir. Tried: ${tried.join(', ')}`);
}

export const launch = (puppeteer) => puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? CHROME_DEFAULT, headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1'] });

/** Messages that are environment noise rather than app bugs. */
const NOISE = [/WebSocket/i, /Download the React DevTools/i, /favicon/i, /\[Reanimated\] Reduced motion/i, /ResizeObserver loop/i];
const SUSPICIOUS = [/\bNaN\b/, /\bundefined\b/, /\[object Object\]/, /Invalid Date/, /\bnull\b(?!\s*$)/i];
const slug = (s, labels = {}) => (s.replace(/[0-9a-f]{8}-0000-4000-8000-[0-9a-f]{12}/g, (id) => labels[id] ?? id.slice(-4)).replace(/^\//, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'root').slice(0, 90);

/**
 * Load one route in a fresh page, wait for the app to settle, screenshot it and collect problems.
 */
export async function capturePage(browser, o) {
  const { origin, fixtures, role, route, width, height, theme, accent, outDir, fullPage, settleMs, noShot } = o;
  const backend = createBackend({ fixtures, role, theme, accent });
  const page = await browser.newPage();
  const problems = { console: [], pageErrors: [], failedRequests: [], blocked: [], overflow: [], suspiciousText: [], warnings: [], errorStates: [] };
  const t0 = Date.now();
  let inflight = 0; let lastActivity = Date.now(); let apiSeen = 0;

  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: theme }]);
  await page.setRequestInterception(true);

  page.on('request', async (req) => {
    const url = req.url();
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) return req.continue();
    if (url.startsWith(FAKE_URL)) {
      inflight++; apiSeen++; lastActivity = Date.now();
      try {
        const r = backend.handle({ method: req.method(), url, headers: req.headers(), body: req.postData() });
        if (r.status >= 400 && r.status !== 204) problems.failedRequests.push(`${r.status} ${req.method()} ${url.replace(FAKE_URL, '')} ${typeof r.body === 'string' ? r.body.slice(0, 160) : ''}`);
        await req.respond({ status: r.status, headers: r.headers, body: r.body });
      } catch (e) {
        problems.failedRequests.push(`handler crash ${req.method()} ${url.replace(FAKE_URL, '')}: ${e.message}`);
        await req.respond({ status: 500, body: 'preview handler error', headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
      } finally { inflight--; lastActivity = Date.now(); }
      return;
    }
    // Everything else on the internet is blocked: the preview must work offline.
    problems.blocked.push(`${req.method()} ${url.slice(0, 120)}`);
    if (req.resourceType() === 'image') return req.respond({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#ccc"/></svg>' });
    return req.abort('blockedbyclient');
  });

  page.on('console', (m) => {
    const text = m.text();
    if (NOISE.some((r) => r.test(text))) return;
    if (m.type() === 'error') { if (!/^Failed to load resource/.test(text)) problems.console.push(text.slice(0, 400)); }
    else if (m.type() === 'warning') problems.warnings.push(text.slice(0, 240));
  });
  page.on('pageerror', (e) => { if (!NOISE.some((r) => r.test(String(e)))) problems.pageErrors.push(String(e.stack ?? e).slice(0, 600)); });

  const session = backend.session;
  const seed = { key: STORAGE_KEY, session: role === 'anon' ? null : session, theme, accent };
  await page.evaluateOnNewDocument((s) => {
    try {
      if (s.session) localStorage.setItem(s.key, JSON.stringify(s.session));
      localStorage.setItem('turnin.theme_pref', s.theme);
      localStorage.setItem('turnin.accent', s.accent);
      localStorage.setItem('turnin.tour_seen', '1');
    } catch { /* storage disabled */ }
    // Realtime: a socket that never connects (the app degrades to pull-to-refresh, as designed).
    class FakeWS {
      constructor(url) { this.url = url; this.readyState = 0; this.CONNECTING = 0; this.OPEN = 1; this.CLOSING = 2; this.CLOSED = 3; }
      send() {} close() { this.readyState = 3; } addEventListener() {} removeEventListener() {}
    }
    window.WebSocket = FakeWS;
  }, seed);

  let navError = null;
  try {
    await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  } catch (e) { navError = e.message; }

  // Settle: no API request in flight, none started for a while, and the document has content.
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
    const quiet = inflight === 0 && Date.now() - lastActivity > (settleMs ?? 600);
    if (quiet && (apiSeen > 0 || Date.now() - t0 > 2500)) break;
  }
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await new Promise((r) => setTimeout(r, 350));

  const dom = await page.evaluate(() => {
    const vw = window.innerWidth;
    const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) { const ox = getComputedStyle(p).overflowX; if (ox !== 'visible') return true; } return false; };
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' && cs.visibility === 'hidden') continue;
      if (r.right > vw + 2 && !clipped(el)) { bad.push(`${el.tagName.toLowerCase()} right=${Math.round(r.right)} w=${Math.round(r.width)} "${(el.textContent ?? '').trim().slice(0, 40)}"`); if (bad.length >= 6) break; }
    }
    const scrollW = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    // largest vertically scrollable element: lets us capture the whole page
    let tallest = 0;
    for (const el of document.querySelectorAll('div')) { const cs = getComputedStyle(el); if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight - el.clientHeight > tallest) tallest = el.scrollHeight - el.clientHeight; }
    const text = document.body.innerText ?? '';
    const alerts = [...document.querySelectorAll('[role=alert]')].map((e) => (e.textContent ?? '').trim().slice(0, 160));
    return { vw, bad, scrollW, tallest, text, alerts, title: document.title };
  });

  if (dom.scrollW > dom.vw + 2) problems.overflow.push(`document scrollWidth ${dom.scrollW} > viewport ${dom.vw}`);
  problems.overflow.push(...dom.bad);
  const expected404 = route.includes('does-not-exist');
  for (const a of dom.alerts) if (/Something went wrong/i.test(a)) problems.errorStates.push(a);
  if (!expected404 && /This page does not exist|Unmatched Route|This screen doesn't exist/i.test(dom.text)) problems.errorStates.push('not-found screen rendered');
  for (const r of SUSPICIOUS) { const m = dom.text.match(new RegExp(`.{0,30}${r.source}.{0,30}`, r.flags)); if (m) problems.suspiciousText.push(m[0].replace(/\s+/g, ' ').trim()); }
  if (role === 'broken') { problems.failedRequests = problems.failedRequests.filter((x) => !/simulated profile/.test(x)); problems.errorStates = []; } // the error screen is the point of this role
  if (navError) problems.pageErrors.push(`navigation: ${navError}`);
  if (dom.text.trim().length < 10) problems.pageErrors.push('blank page (almost no text rendered)');

  let file = null;
  if (!noShot) {
    mkdirSync(outDir, { recursive: true });
    file = path.join(outDir, `${slug(route, fixtures.IDS.labels)}__${width}__${theme}.png`);
    if (fullPage && dom.tallest > 8) {
      const h = Math.min(height + dom.tallest, 6000);
      await page.setViewport({ width, height: h, deviceScaleFactor: 1 });
      await new Promise((r) => setTimeout(r, 350));
    }
    await page.screenshot({ path: file });
  }
  await page.close();
  return { route, role, width, theme, file, ms: Date.now() - t0, views: [...new Set(backend.calls)], problems };
}

export const hasProblems = (r, strict = false) => {
  const p = r.problems;
  return p.console.length + p.pageErrors.length + p.failedRequests.length + p.overflow.length + p.errorStates.length + p.suspiciousText.length + (strict ? p.warnings.length : 0) > 0;
};
