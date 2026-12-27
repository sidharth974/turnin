#!/usr/bin/env node
// Builds the Turnin marketing site.
//   docs/src/*.html            pages (first line: <!--meta {json}-->)
//   docs/src/partials/*.html   shared head / nav / footer
//   docs/src/scenes/*.html     reusable animated demo scenes, included with {{scene:name}}
//   docs/src/css/*.css         bundled into docs/style.css (+ critical CSS inlined in <head>)
//   docs/src/js/main.js        bundled by esbuild into docs/site.js
// Outputs (docs/): *.html, style.css, site.js, assets/, sitemap.xml, robots.txt, site.webmanifest
// Usage: node scripts/build-site.mjs   (env: SITE_BASE_URL, SITE_CONTACT_EMAIL, SITE_WEB_APP_URL, SITE_REPO, SITE_STRICT=1)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'docs/src');
const out = join(root, 'docs');
const nm = join(root, 'node_modules');
const read = (p) => readFileSync(p, 'utf8');
const mk = (p) => mkdirSync(p, { recursive: true });

// ---------------------------------------------------------------- config
const cfg = JSON.parse(read(join(root, 'site.config.json')));
const env = process.env;
const baseUrl = (env.SITE_BASE_URL || cfg.baseUrl).replace(/\/+$/, '');
const contactEmail = env.SITE_CONTACT_EMAIL || cfg.contactEmail;
const webAppUrl = env.SITE_WEB_APP_URL || cfg.webAppUrl;
const repo = env.SITE_REPO || cfg.repo;
const repoUrl = `https://github.com/${repo}`;
const releasesUrl = `${repoUrl}/releases/latest`;
const placeholders = [];
if (/example\.invalid/.test(baseUrl)) placeholders.push('baseUrl');
if (/example\.invalid/.test(contactEmail)) placeholders.push('contactEmail');
if (/example\.invalid/.test(webAppUrl)) placeholders.push('webAppUrl');
if (/OWNER/.test(repo)) placeholders.push('repo');
if (placeholders.length) {
  const msg = `site.config.json still has placeholder values: ${placeholders.join(', ')}`;
  if (env.SITE_STRICT === '1') { console.error('ERROR: ' + msg); process.exit(1); }
  console.warn('warning: ' + msg);
}
const basePath = new URL(baseUrl).pathname.replace(/\/+$/, '');
const host = new URL(baseUrl).host;
const vars = {
  name: cfg.name, tagline: cfg.tagline, baseUrl, CONTACT_EMAIL: contactEmail, WEB_APP_URL: webAppUrl,
  REPO_URL: repoUrl, RELEASES_URL: releasesUrl, OPERATOR: cfg.operatorName, UPDATED: cfg.lastUpdated,
  YEAR: String(new Date().getFullYear()),
};

// ---------------------------------------------------------------- icons (lucide-static, ISC licence)
const iconCache = {};
function icon(name) {
  if (!iconCache[name]) {
    const f = join(nm, 'lucide-static/icons', `${name}.svg`);
    if (!existsSync(f)) throw new Error(`unknown icon "${name}"`);
    const inner = read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
    iconCache[name] = `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
  }
  return iconCache[name];
}
const logoInline = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path class="l-sheet" d="M12 6h30l14 14v34a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z"/><path class="l-fold" d="M42 6v10a4 4 0 0 0 4 4h10z"/><path class="l-check" d="M20 36l8 8 16-17"/></svg>';
const logoSvg = (sheet = '#3F4BD8', fold = '#98A0F5', bg = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${bg}<path d="M12 6h30l14 14v34a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="${sheet}"/><path d="M42 6v10a4 4 0 0 0 4 4h10z" fill="${fold}"/><path d="M20 36l8 8 16-17" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------------------------------------------------------------- content helpers
const LANGS = ['Python', 'JavaScript', 'TypeScript', 'Java', 'C', 'C++', 'C#', 'Go', 'Rust', 'Kotlin', 'Swift', 'Ruby', 'PHP', 'R', 'Haskell', 'Scala', 'Lua', 'Perl', 'Dart', 'Bash', 'SQL', 'Julia'];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function timelineBars() {
  const r = mulberry(7);
  let h = '';
  for (let i = 0; i < 60; i++) {
    const quiet = (i > 22 && i < 27) || (i > 41 && i < 44);
    const v = quiet ? 6 + r() * 6 : 22 + r() * 70;
    h += `<i style="--h:${v.toFixed(0)}%;--i:${i}"></i>`;
  }
  return h;
}
const macros = {
  'timeline-bars': timelineBars,
  'lang-ticker-a': () => LANGS.slice(0, 11).map((l) => `<li>${l}</li>`).join(''),
  'lang-ticker-b': () => LANGS.slice(11).map((l) => `<li>${l}</li>`).join(''),
  'lang-grid': () => LANGS.map((l) => `<li><span class="lg-dot"></span>${l}</li>`).join(''),
  'lang-count': () => String(LANGS.length),
};

function expand(html, ctx) {
  for (let pass = 0; pass < 6; pass++) {
    const before = html;
    html = html
      .replace(/\{\{scene:([a-z0-9-]+)\}\}/g, (_, n) => read(join(src, 'scenes', `${n}.html`)))
      .replace(/\{\{include:([a-z0-9-]+)\}\}/g, (_, n) => read(join(src, 'partials', `${n}.html`)))
      .replace(/\{\{icon:([a-z0-9-]+)\}\}/g, (_, n) => icon(n))
      .replace(/\{\{logo\}\}/g, logoInline)
      .replace(/\{\{macro:([a-z0-9-]+)\}\}/g, (_, n) => macros[n]())
      .replace(/\{\{page:([a-zA-Z]+)\}\}/g, (_, k) => ctx[k] ?? '')
      .replace(/\{\{([A-Za-z_]+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
    if (html === before) break;
  }
  return html;
}

// ---------------------------------------------------------------- assets
mk(join(out, 'assets/fonts')); mk(join(out, 'assets/og'));
const fonts = {
  'inter.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'fraunces.woff2': '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
  'fraunces-italic.woff2': '@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2',
  'jetbrains-mono.woff2': '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2',
};
for (const [to, from] of Object.entries(fonts)) copyFileSync(join(nm, from), join(out, 'assets/fonts', to));

const png = (svg, width, opts = {}) => new Resvg(svg, { fitTo: { mode: 'width', value: width }, ...opts }).render().asPng();
writeFileSync(join(out, 'assets/logo.svg'), logoSvg());
writeFileSync(join(out, 'assets/favicon.svg'), logoSvg());
const iconBg = (r) => `<rect width="64" height="64" rx="${r}" fill="#F7F3EA"/>`;
const squareLogo = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#F7F3EA"/><g transform="translate(${pad} ${pad}) scale(${(64 - 2 * pad) / 64})">${logoSvg().replace(/<svg[^>]*>|<\/svg>/g, '')}</g></svg>`;
writeFileSync(join(out, 'assets/favicon-32.png'), png(logoSvg(), 32));
writeFileSync(join(out, 'assets/apple-touch-icon.png'), png(squareLogo(8), 180));
writeFileSync(join(out, 'assets/icon-192.png'), png(squareLogo(8), 192));
writeFileSync(join(out, 'assets/icon-512.png'), png(squareLogo(8), 512));
void iconBg;

const fontFiles = [
  join(nm, '@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf'),
  join(nm, '@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  join(nm, '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
];
function wrap(text, max) {
  const lines = []; let cur = '';
  for (const w of text.split(' ')) { if ((cur + ' ' + w).trim().length > max) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  return lines;
}
function ogSvg(title, desc) {
  const tl = wrap(title, 22).slice(0, 3);
  const dl = wrap(desc, 58).slice(0, 2);
  const ty = 250;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#F7F3EA"/>
<g stroke="#E1D9C7" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<line x1="0" x2="1200" y1="${70 + i * 52}" y2="${70 + i * 52}"/>`).join('')}</g>
<line x1="96" x2="96" y1="0" y2="630" stroke="#E6A4A4" stroke-width="2" opacity=".7"/>
<g transform="translate(130 56) scale(1.1)">${logoSvg().replace(/<svg[^>]*>|<\/svg>/g, '')}</g>
<text x="210" y="102" font-family="Fraunces" font-weight="600" font-size="44" fill="#17161C">Turnin</text>
${tl.map((l, i) => `<text x="130" y="${ty + i * 84}" font-family="Fraunces" font-weight="600" font-size="74" fill="#17161C">${esc(l)}</text>`).join('')}
${dl.map((l, i) => `<text x="130" y="${ty + tl.length * 84 + 18 + i * 40}" font-family="Inter" font-size="30" fill="#4a4856">${esc(l)}</text>`).join('')}
<path d="M1010 0h190v190z" fill="#3F4BD8"/><path d="M1010 0l190 190h-120a70 70 0 0 1-70-70z" fill="#98A0F5"/>
<text x="130" y="590" font-family="Inter" font-weight="500" font-size="24" fill="#3F4BD8">${esc(host)}</text>
</svg>`;
}
function ogPng(title, desc) {
  return png(ogSvg(title, desc), 1200, { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Inter' } });
}

// ---------------------------------------------------------------- css + js
const cssOrder = ['critical.css', 'components.css', 'scenes.css'];
const criticalRaw = read(join(src, 'css/critical.css'));
const fullRaw = cssOrder.map((f) => read(join(src, 'css', f))).join('\n');
const minCss = async (s) => (await transform(s, { loader: 'css', minify: true })).code;
const criticalCss = await minCss(criticalRaw);
writeFileSync(join(out, 'style.css'), await minCss(fullRaw));
await build({
  entryPoints: [join(src, 'js/main.js')], bundle: true, minify: true, format: 'iife', target: ['es2019'],
  outfile: join(out, 'site.js'), legalComments: 'none', logLevel: 'warning',
});

// ---------------------------------------------------------------- pages
const pages = [];
const files = readdirSync(src).filter((f) => f.endsWith('.html'));
for (const f of files) {
  const raw = read(join(src, f));
  const m = raw.match(/^<!--meta\s*([\s\S]*?)-->\s*/);
  if (!m) throw new Error(`${f}: missing <!--meta {...}--> header`);
  pages.push({ file: f, slug: f.replace(/\.html$/, ''), meta: JSON.parse(m[1]), body: raw.slice(m[0].length) });
}

const head = read(join(src, 'partials/head.html'));
const nav = read(join(src, 'partials/nav.html'));
const footer = read(join(src, 'partials/footer.html'));
const navLinks = [['features', 'Features'], ['code-lab', 'Code Lab'], ['integrity', 'Integrity'], ['security', 'Security'], ['for-students', 'Students'], ['for-professors', 'Professors']];

function jsonLd(p) {
  const blocks = [];
  if (p.slug === 'index') {
    blocks.push({
      '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: cfg.name, applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web, iOS, Android', description: p.meta.description, url: baseUrl + '/', image: `${baseUrl}/assets/og/index.png`,
      featureList: ['Typed, file and quiz assignments', 'In-app code editor with automatic tests', 'Cohort similarity review for professors', 'Doubt threads and regrade requests', 'Transparent communities'],
    });
  }
  if (p.slug === 'faq') {
    const qa = [...p.html.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<div class="faq-a">([\s\S]*?)<\/div>/g)].map((x) => ({
      '@type': 'Question', name: x[1].replace(/<[^>]+>/g, '').trim(), acceptedAnswer: { '@type': 'Answer', text: x[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() },
    }));
    blocks.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa });
  }
  return blocks.map((b) => `<script type="application/ld+json">${JSON.stringify(b).replace(/</g, '\\u003c')}</script>`).join('');
}

for (const p of pages) {
  const url = p.slug === 'index' ? `${baseUrl}/` : `${baseUrl}/${p.file}`;
  const title = p.meta.home ? p.meta.title : `${p.meta.title} · ${cfg.name}`;
  const ctx = { title: esc(title), description: esc(p.meta.description), canonical: url, slug: p.slug, ogImage: `${baseUrl}/assets/og/${p.slug}.png`, critical: criticalCss };
  p.html = expand(p.body, ctx);
  const navHtml = expand(nav, ctx).replace('{{nav-links}}', navLinks.map(([s, l]) => `<a href="${s}.html"${p.slug === s ? ' aria-current="page"' : ''}>${l}</a>`).join(''));
  const baseTag = p.slug === '404' ? `<base href="${/example\.invalid/.test(baseUrl) ? '/' : baseUrl + '/'}">` : '';
  const robots = p.meta.noindex ? '<meta name="robots" content="noindex">' : '';
  const headHtml = expand(head, { ...ctx, extraHead: baseTag + robots + jsonLd(p) });
  const bodyClass = p.meta.bodyClass ? ` class="${p.meta.bodyClass}"` : '';
  const html = `<!DOCTYPE html>\n<html lang="en">\n<head>\n${headHtml}\n</head>\n<body${bodyClass} data-page="${p.slug}">\n${navHtml}\n<main id="main" tabindex="-1">\n${p.html}\n</main>\n${expand(footer, ctx)}\n<script src="site.js" defer></script>\n</body>\n</html>\n`;
  writeFileSync(join(out, p.file), html.replace(/<!--(?!\[)[\s\S]*?-->/g, ''));
  writeFileSync(join(out, `assets/og/${p.slug}.png`), ogPng(p.meta.ogTitle || p.meta.title, p.meta.description));
  console.log('built docs/' + p.file);
}

// ---------------------------------------------------------------- sitemap, robots, manifest
const today = cfg.lastUpdated;
const indexable = pages.filter((p) => !p.meta.noindex);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map((p) => `  <url><loc>${p.slug === 'index' ? baseUrl + '/' : `${baseUrl}/${p.file}`}</loc><lastmod>${today}</lastmod><priority>${p.slug === 'index' ? '1.0' : '0.7'}</priority></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
writeFileSync(join(out, 'site.webmanifest'), JSON.stringify({
  name: cfg.name, short_name: cfg.name, description: 'Assignments, handed in calmly.', start_url: `${basePath}/`, display: 'browser',
  background_color: '#F7F3EA', theme_color: '#3F4BD8',
  icons: [{ src: 'assets/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2) + '\n');
console.log(`done: ${pages.length} pages, base ${baseUrl}`);
