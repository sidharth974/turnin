#!/usr/bin/env node
// Assembles the GitHub Pages artifact: marketing site at the root, the Expo web app under /app/.
// Usage: node scripts/assemble-pages.mjs <marketing-dir> <app-dist-dir> <out-dir> <base-path>   (base-path e.g. /turnin, or empty)
// GitHub Pages has no SPA fallback, so unknown paths under /app/ hit the root 404.html; a tiny script there redirects to
// /app/?p=<path> and a matching script in the app's index.html restores the original URL before the router starts.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, writeFileSync as w } from 'node:fs';
import { join } from 'node:path';

const [marketing, appDist, out, baseArg = ''] = process.argv.slice(2);
if (!marketing || !appDist || !out) { console.error('usage: assemble-pages.mjs <marketing> <app-dist> <out> [base-path]'); process.exit(1); }
const base = baseArg.replace(/\/+$/, '');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const f of ['style.css', 'site.js', 'sitemap.xml', 'robots.txt', 'site.webmanifest']) cpSync(join(marketing, f), join(out, f));
for (const f of (await import('node:fs')).readdirSync(marketing)) if (f.endsWith('.html')) cpSync(join(marketing, f), join(out, f));
cpSync(join(marketing, 'assets'), join(out, 'assets'), { recursive: true });
cpSync(appDist, join(out, 'app'), { recursive: true });
w(join(out, '.nojekyll'), '');

const appPrefix = `${base}/app/`;
// 1. app index.html: restore the deep link that 404.html encoded in ?p=
const idx = join(out, 'app', 'index.html');
const restore = `<script>(function(){var l=window.location,p=new URLSearchParams(l.search).get('p');if(p!==null&&l.pathname==${JSON.stringify(appPrefix)}){window.history.replaceState(null,'',${JSON.stringify(appPrefix)}+p.replace(/^\\//,''))}})();</script>`;
let html = readFileSync(idx, 'utf8');
if (!html.includes('<head>')) throw new Error('app index.html has no <head>');
html = html.replace('<head>', '<head>' + restore);
writeFileSync(idx, html);
// 2. root 404.html: send unknown /app/... paths to the app shell
const nf = join(out, '404.html');
if (existsSync(nf)) {
  const redirect = `<script>(function(){var l=window.location,a=${JSON.stringify(appPrefix)};if(l.pathname.indexOf(a)===0&&l.pathname.length>a.length){l.replace(a+'?p='+encodeURIComponent(l.pathname.slice(a.length)+l.search+l.hash))}})();</script>`;
  let h = readFileSync(nf, 'utf8');
  h = h.replace('<head>', '<head>' + redirect);
  writeFileSync(nf, h);
}
console.log(`assembled ${out} (base "${base}")`);
