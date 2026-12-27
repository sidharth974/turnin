#!/usr/bin/env node
// Authenticated, offline UI preview of the Turnin web app. See README.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ensureWebExport, DIST, MOBILE, PREVIEW_DIR, loadFixtures } from './lib/build.mjs';
import { capturePage, hasProblems, launch, loadPuppeteer } from './lib/capture.mjs';
import { ROLES, discoverAppRoutes, routesFor, uncoveredRoutes } from './lib/routes.mjs';
import { serveDist } from './lib/static-server.mjs';

const DEFAULT_OUT = '/private/tmp/claude-502/s/402026664366/scratchpad/preview';
const HELP = `Usage: node scripts/ui-preview/run.mjs --role <${ROLES.join('|')}> [--all | --routes a,b,c] [options]

  --role         student | prof | admin (signed-in; also student-idle, prof-zero, prof-new = home-screen states) or anon | new | pending | broken (auth-state screens)
  --all          every route of the role (see README for the list; --list prints it)
  --routes       comma separated paths (query strings allowed, e.g. /doubts?course=<id>)
  --out DIR      screenshot directory (default ${DEFAULT_OUT}/<role>)
  --widths       default 1440,390          --height 900 (viewport height, 844 is used for widths <= 480)
  --themes       default light,dark        --accent indigo|teal|forest|amber|rose|slate
  --route-check  smoke test: no screenshots, exit 1 on console errors, uncaught exceptions, failed requests, overflow, error states
  --viewport-only  do not expand the viewport to capture the whole scrollable page
  --strict       also fail on console warnings        --rebuild  force a fresh web export
  --no-build     use dist-preview as is               --concurrency N (default 4)
  --list         print the routes and exit            --json FILE  write the full report
`;

function parse(argv) {
  const o = { widths: '1440,390', themes: 'light,dark', height: 900, accent: 'indigo', concurrency: 4 };
  const bool = new Set(['all', 'route-check', 'viewport-only', 'strict', 'rebuild', 'no-build', 'list', 'help']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const k = a.slice(2);
    o[k] = bool.has(k) ? true : argv[++i];
    if (!bool.has(k) && o[k] === undefined) throw new Error(`--${k} needs a value`);
  }
  return o;
}

async function main() {
  const o = parse(process.argv.slice(2));
  if (o.help || !o.role) { console.log(HELP); process.exit(o.help ? 0 : 2); }
  if (!ROLES.includes(o.role)) throw new Error(`--role must be one of ${ROLES.join(', ')}`);

  const fixtures = await loadFixtures();
  const full = routesFor(o.role, fixtures.IDS);
  const routes = o.routes ? o.routes.split(',').map((r) => (r.startsWith('/') ? r : `/${r}`)) : o.all || o['route-check'] ? full : null;
  if (o.list) { console.log(full.join('\n')); return; }
  if (!routes) throw new Error('give --all, --route-check or --routes');

  // Keep the route table honest: warn about screens in src/app that no role lists.
  const everything = ROLES.flatMap((r) => routesFor(r, fixtures.IDS));
  const missing = uncoveredRoutes(discoverAppRoutes(path.join(MOBILE, 'src/app')), everything);
  if (missing.length) console.warn(`warning: app routes with no entry in lib/routes.mjs: ${missing.join(', ')}`);

  if (!o['no-build']) ensureWebExport({ rebuild: !!o.rebuild, log: (m) => console.log(m) });
  const server = await serveDist(DIST);
  const origin = `http://127.0.0.1:${server.port}`;
  const puppeteer = loadPuppeteer(PREVIEW_DIR);
  const browser = await launch(puppeteer);

  const pretty = (r) => r.replace(/[0-9a-f]{8}-0000-4000-8000-[0-9a-f]{12}/g, (id) => `<${fixtures.IDS.labels[id] ?? id.slice(-4)}>`);
  const outDir = o.out ?? path.join(DEFAULT_OUT, o.role);
  const widths = o.widths.split(',').map(Number);
  const themes = o.themes.split(',');
  const jobs = [];
  for (const route of routes) for (const width of widths) for (const theme of themes) jobs.push({ route, width, theme });
  console.log(`${o.role}: ${routes.length} routes x ${widths.length} widths x ${themes.length} themes = ${jobs.length} pages${o['route-check'] ? ' (route-check)' : ` -> ${outDir}`}`);

  const results = [];
  let next = 0;
  const worker = async () => {
    for (;;) {
      const j = jobs[next++];
      if (!j) return;
      try {
        const r = await capturePage(browser, { origin, fixtures, role: o.role, ...j, height: j.width <= 480 ? 844 : Number(o.height), accent: o.accent, outDir, fullPage: !o['viewport-only'], noShot: !!o['route-check'] });
        results.push(r);
        const bad = hasProblems(r, !!o.strict);
        console.log(`${bad ? 'FAIL' : ' ok '} ${pretty(j.route)} @${j.width} ${j.theme} (${r.ms}ms)`);
      } catch (e) {
        results.push({ ...j, role: o.role, file: null, ms: 0, views: [], problems: { console: [], pageErrors: [`harness: ${e.message}`], failedRequests: [], blocked: [], overflow: [], suspiciousText: [], warnings: [], errorStates: [] } });
        console.log(`FAIL ${j.route} @${j.width} ${j.theme} harness: ${e.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Number(o.concurrency)) }, worker));
  await browser.close();
  await server.close();

  // ---- summary
  const order = (r) => `${routes.indexOf(r.route).toString().padStart(4, '0')}${r.width}${r.theme}`;
  results.sort((a, b) => order(a).localeCompare(order(b)));
  const failing = results.filter((r) => hasProblems(r, !!o.strict));
  console.log(`\n=== summary: ${results.length - failing.length}/${results.length} pages clean, ${failing.length} with problems ===`);
  const byRoute = new Map();
  for (const r of failing) { if (!byRoute.has(r.route)) byRoute.set(r.route, []); byRoute.get(r.route).push(r); }
  for (const [route, rs] of byRoute) {
    console.log(`\n${pretty(route)}`);
    const grouped = new Map();
    for (const r of rs) {
      const p = r.problems;
      const lines = [...p.pageErrors.map((x) => `uncaught: ${x.split('\n')[0]}`), ...p.console.map((x) => `console.error: ${x.split('\n')[0]}`), ...p.failedRequests.map((x) => `request: ${x}`), ...p.errorStates.map((x) => `error-state: ${x}`),
        ...p.overflow.map((x) => `overflow: ${x}`), ...p.suspiciousText.map((x) => `text: "${x}"`), ...(o.strict ? p.warnings.map((x) => `warn: ${x}`) : [])];
      for (const l of lines) { if (!grouped.has(l)) grouped.set(l, []); grouped.get(l).push(r); }
    }
    for (const [l, list] of grouped) console.log(`  [${[...new Set(list.map((r) => `${r.width}/${r.theme}`))].join(' ')}] ${l}${list[0].file ? `\n      ${list[0].file}` : ''}`);
  }
  const blocked = [...new Set(results.flatMap((r) => r.problems.blocked))];
  if (blocked.length) console.log(`\nblocked external requests (offline mode): ${blocked.slice(0, 8).join(' | ')}${blocked.length > 8 ? ` ... +${blocked.length - 8}` : ''}`);
  if (o.json) { mkdirSync(path.dirname(o.json), { recursive: true }); writeFileSync(o.json, JSON.stringify(results, null, 2)); console.log(`report: ${o.json}`); }
  if (!o['route-check'] && results.some((r) => r.file)) console.log(`\nscreenshots: ${outDir}`);
  process.exit(o['route-check'] && failing.length ? 1 : 0);
}

main().catch((e) => { console.error(e.stack ?? e); process.exit(2); });
