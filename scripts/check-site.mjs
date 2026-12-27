#!/usr/bin/env node
// Sanity checks for the built marketing site (run after scripts/build-site.mjs).
//  - every internal link, asset, #fragment, CSS url() and sitemap entry resolves to a file
//  - HTML is balanced, ids are unique, images have alt text, one <h1> per page, required SEO tags exist
//  - no unreplaced {{template}} variables, no lorem ipsum
// Usage: node scripts/check-site.mjs        (exit code 1 on any error; warnings do not fail)
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const docs = join(root, 'docs');
const srcPages = readdirSync(join(docs, 'src')).filter((f) => f.endsWith('.html'));
const errors = [];
const warnings = [];
const placeholderPages = [];
const err = (p, m) => errors.push(`${p}: ${m}`);
const warn = (p, m) => warnings.push(`${p}: ${m}`);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const idsByPage = {};
let external = 0;
let checkedLinks = 0;

function parse(file, html) {
  const noScript = html.replace(/<script[\s\S]*?<\/script>/gi, '<script></script>').replace(/<style[\s\S]*?<\/style>/gi, '<style></style>').replace(/<!--[\s\S]*?-->/g, '');
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'=<>`/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
  const stack = [];
  const ids = new Set();
  const tags = [];
  let m;
  while ((m = tagRe.exec(noScript))) {
    const full = m[0];
    const name = m[1].toLowerCase();
    const closing = full.startsWith('</');
    const attrs = {};
    for (const a of m[2].matchAll(/([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    if (closing) {
      const top = stack.pop();
      if (top !== name) { err(file, `closing </${name}> does not match <${top ?? 'nothing'}>`); if (top && stack.includes(name)) while (stack.length && stack.pop() !== name); }
    } else {
      tags.push({ name, attrs });
      if (attrs.id) { if (ids.has(attrs.id)) err(file, `duplicate id "${attrs.id}"`); ids.add(attrs.id); }
      if (!VOID.has(name) && !m[3]) stack.push(name);
    }
  }
  if (stack.length) err(file, `unclosed tags: ${stack.join(', ')}`);
  // stray angle brackets
  const stray = noScript.replace(tagRe, '').match(/<(?![!\/a-zA-Z])/g);
  if (stray) err(file, 'stray "<" in text');
  return { tags, ids, text: noScript };
}

function resolveRef(fromFile, ref, base) {
  const [pathPart, frag] = ref.split('#');
  const clean = decodeURIComponent(pathPart.split('?')[0]);
  const target = clean === '' ? fromFile : resolve(base === '/' ? docs : docs, clean.startsWith('/') ? '.' + clean : clean);
  return { target, frag };
}

const pages = {};
for (const f of srcPages) {
  const file = join(docs, f);
  if (!existsSync(file)) { err(f, 'not built (run site:build)'); continue; }
  const html = readFileSync(file, 'utf8');
  pages[f] = { file, html, ...parse(f, html) };
  idsByPage[f] = pages[f].ids;
}

for (const [f, p] of Object.entries(pages)) {
  const { tags, html } = p;
  // required head tags
  const meta = (n, a = 'name') => tags.find((t) => t.name === 'meta' && t.attrs[a] === n)?.attrs.content;
  if (!/<title>[^<]{5,}<\/title>/.test(html)) err(f, 'missing <title>');
  if (!(meta('description') || '').length) err(f, 'missing meta description');
  else if (meta('description').length > 200) warn(f, `meta description is ${meta('description').length} chars`);
  if (!tags.find((t) => t.name === 'link' && t.attrs.rel === 'canonical')) err(f, 'missing canonical');
  for (const k of ['og:title', 'og:description', 'og:image', 'og:url']) if (!meta(k, 'property')) err(f, `missing ${k}`);
  for (const k of ['twitter:card', 'twitter:image']) if (!meta(k)) err(f, `missing ${k}`);
  const h1 = tags.filter((t) => t.name === 'h1').length;
  if (h1 !== 1) err(f, `expected 1 <h1>, found ${h1}`);
  if (!tags.find((t) => t.name === 'main' && t.attrs.id === 'main')) err(f, 'missing <main id="main">');
  if (!/<html lang="/.test(html)) err(f, 'missing <html lang>');
  for (const t of tags.filter((t) => t.name === 'img')) if (t.attrs.alt === undefined) err(f, `<img src="${t.attrs.src}"> has no alt`);
  for (const t of tags.filter((t) => t.name === 'button')) if (!t.attrs.type) warn(f, '<button> without type');
  if (/\{\{[^}]*\}\}/.test(html)) err(f, `unreplaced template variable ${html.match(/\{\{[^}]*\}\}/)[0]}`);
  if (/lorem ipsum/i.test(html)) err(f, 'lorem ipsum');
  if (/example\.invalid/.test(html)) placeholderPages.push(f);

  // references
  const baseHref = tags.find((t) => t.name === 'base')?.attrs.href;
  const refs = [];
  for (const t of tags) {
    if (t.name === 'base') continue;
    for (const k of ['href', 'src', 'poster']) if (t.attrs[k] !== undefined) refs.push([t.name, k, t.attrs[k]]);
    if (t.attrs.srcset) for (const s of t.attrs.srcset.split(',')) refs.push([t.name, 'srcset', s.trim().split(/\s+/)[0]]);
  }
  for (const [tag, attr, ref] of refs) {
    if (!ref || /^(mailto:|tel:|data:|javascript:)/.test(ref)) continue;
    if (/^https?:\/\//.test(ref) || ref.startsWith('//')) {
      external++;
      continue;
    }
    if (tag === 'link' && attr === 'href' && ref.startsWith('#')) continue;
    checkedLinks++;
    const { target, frag } = resolveRef(p.file, ref, baseHref);
    if (!existsSync(target) || !statSync(target).isFile()) { err(f, `<${tag} ${attr}="${ref}"> not found`); continue; }
    if (frag && extname(target) === '.html') {
      const name = target.slice(docs.length + 1);
      if (!idsByPage[name]?.has(frag)) err(f, `fragment #${frag} not found in ${name}`);
    }
  }
}

// every id referenced by aria-controls / aria-labelledby / for exists in its page
for (const [f, p] of Object.entries(pages)) {
  for (const t of p.tags) for (const k of ['aria-controls', 'aria-labelledby', 'aria-describedby']) {
    if (t.attrs[k]) for (const id of t.attrs[k].split(/\s+/)) if (!p.ids.has(id)) err(f, `${k}="${id}" has no matching id`);
  }
}

// CSS url() and JS sanity
const css = readFileSync(join(docs, 'style.css'), 'utf8');
for (const m of css.matchAll(/url\(["']?([^)"']+)["']?\)/g)) {
  if (/^(data:|https?:)/.test(m[1])) continue;
  checkedLinks++;
  if (!existsSync(join(docs, m[1]))) err('style.css', `url(${m[1]}) not found`);
}
if (!existsSync(join(docs, 'site.js')) || statSync(join(docs, 'site.js')).size < 5000) err('site.js', 'missing or too small');

// sitemap + robots + manifest
const sm = readFileSync(join(docs, 'sitemap.xml'), 'utf8');
for (const m of sm.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const path = new URL(m[1]).pathname.replace(/^\/[^/]*\//, (x) => x).split('/').pop() || 'index.html';
  if (!existsSync(join(docs, path))) err('sitemap.xml', `${m[1]} has no file ${path}`);
}
if (!/Sitemap:/.test(readFileSync(join(docs, 'robots.txt'), 'utf8'))) err('robots.txt', 'missing Sitemap line');
const manifest = JSON.parse(readFileSync(join(docs, 'site.webmanifest'), 'utf8'));
for (const i of manifest.icons) if (!existsSync(join(docs, i.src))) err('site.webmanifest', `${i.src} not found`);
for (const f of srcPages) if (!existsSync(join(docs, 'assets/og', f.replace('.html', '.png')))) err(f, 'OG image missing');

// JSON-LD parses
for (const [f, p] of Object.entries(pages)) {
  for (const m of p.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { err(f, 'invalid JSON-LD'); }
  }
}

console.log(`checked ${Object.keys(pages).length} pages, ${checkedLinks} internal references, ${external} external links (not fetched)`);
if (placeholderPages.length) console.warn(`warning: ${placeholderPages.length} page(s) still contain example.invalid placeholders; set site.config.json / SITE_* env before publishing`);
for (const w of warnings) console.warn('warning: ' + w);
if (errors.length) {
  for (const e of errors) console.error('ERROR: ' + e);
  console.error(`\n${errors.length} error(s)`);
  process.exit(1);
}
console.log('site check passed');
