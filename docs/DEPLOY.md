# Deploy (to be filled once the Supabase project exists)

## Marketing site (GitHub Pages)

The public website is built from `docs/src/` by `scripts/build-site.mjs` (Node 20, esbuild, no framework). Pages, shared partials (`docs/src/partials`), reusable animated scenes (`docs/src/scenes`), CSS (`docs/src/css`) and the scene JavaScript modules (`docs/src/js`) are bundled into `docs/*.html`, `docs/style.css`, `docs/site.js`, `docs/assets/**`, `sitemap.xml`, `robots.txt` and `site.webmanifest`. Fonts (Inter, Fraunces, JetBrains Mono) are copied from npm packages and self-hosted; OG images, favicons and touch icons are generated at build time.

### Commands (repo root)
```
npm install
npm run site:build     # build everything into docs/
npm run site:serve     # build, then serve docs/ on http://localhost:4173
node scripts/check-site.mjs   # link / asset / fragment / HTML / SEO checker (must pass; also run in CI)
```

### Configure before publishing
Edit `site.config.json` (or set the env vars, which win): `baseUrl` / `SITE_BASE_URL` (canonical URLs, sitemap, OG tags), `contactEmail` / `SITE_CONTACT_EMAIL` (the `{{CONTACT_EMAIL}}` variable used by the privacy page, terms and footer), `webAppUrl` / `SITE_WEB_APP_URL`, `repo` / `SITE_REPO` (`owner/name`, used for the GitHub Releases APK link) and `operatorName`. The defaults are placeholders on `example.invalid` or `OWNER`; the build warns while they remain and fails if `SITE_STRICT=1`.

### Publish
1. Repo Settings > Pages > Source: **GitHub Actions**.
2. Optional repository variables (Settings > Secrets and variables > Actions > Variables): `SITE_BASE_URL` (defaults to the Pages URL), `SITE_CONTACT_EMAIL`, `SITE_WEB_APP_URL`, `SITE_STRICT=1` (fail the build on placeholders).
3. Push to `main`. `.github/workflows/site.yml` runs when `docs/src/**`, the build/check scripts, `site.config.json` or `package*.json` change: it builds, runs `check-site`, and deploys with `actions/deploy-pages`. It can also be started manually (workflow_dispatch).
4. Custom domain: add it under Settings > Pages, then set `SITE_BASE_URL` to `https://your.domain`. For a project page without a custom domain `baseUrl` includes the repository path (e.g. `https://owner.github.io/turnin`); the 404 page then uses that path as its `<base>`.
5. Before launch, review `docs/src/privacy.html` and `docs/src/terms.html` with the person or institution that operates the service (retention periods, governing law, grievance contact) and edit them if your deployment differs.
