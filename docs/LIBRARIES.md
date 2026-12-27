# Libraries (reused from Opinion Threads)

Same stack so code can be copied across. Versions are what Opinion Threads ships today; keep them in step.

## Core
| Library | Version | Use |
|---|---|---|
| expo | ~58.1 | SDK, build, OTA (`expo-updates`) |
| react-native / react | 0.88 / 19.3 | UI |
| typescript | ~6.0 | types (DB types hand-written in `src/types/db.ts`) |
| expo-router | ~58.0 | file routes, typed routes |
| @tanstack/react-query | ^5.108 | server state, optimistic updates |
| @supabase/supabase-js | ^2.109 | auth, RPC, storage, realtime |
| react-native-url-polyfill | ^4 | supabase-js on RN |
| @react-native-async-storage/async-storage | 2.2 | session + small flags |

## UI and motion
| Library | Use |
|---|---|
| lucide-react-native | all icons (no emoji as icons) |
| @expo-google-fonts/inter + expo-font | Inter 400/500/600/700 |
| expo-linear-gradient | gradient fades |
| react-native-svg 15 | avatars, share cards, charts |
| react-native-reanimated 4 + worklets, gesture-handler 3 | gestures, sheets |
| RN `Animated` | the motion kit (`components/ui/motion.tsx`), native driver |
| expo-haptics | `selectionAsync` on toggles/reactions |
| expo-image | cached images |
| expo-system-ui, expo-status-bar, react-native-safe-area-context, react-native-screens | system chrome |
| No UI kit | the theme and primitives are our own |

## Avatars (DiceBear, all CC0)
- `@dicebear/core` ^9.4 + 16 static styles: lorelei, lorelei-neutral, notionists, notionists-neutral, adventurer, micah, big-smile, fun-emoji, avataaars, bottts, open-peeps, pixel-art, miniavs, croodles, thumbs, shapes.
- `dicebear-core11` (alias of `@dicebear/core@11.2.0`) + `@dicebear/styles` 11.2 for the 9 **animated** styles.
- Rendered as SVG strings through `react-native-svg` `SvgXml`. Style + seed are stored as a short code `db:<style>:<seed>` (<=16 chars); the background colour is a separate pastel derived from the seed.
- Animated styles use CSS inside the SVG, which `react-native-svg` can't play. `react-native-webview` shows them in a script-free WebView over the static drawing, and only on big avatars (profile header, editor). Lists and comments always render the still version.
- Why two core versions: v9 keeps existing avatars identical; v11 is needed only for animation.

## GIFs
- **GIPHY** REST API (Tenor's API shut down 2026-06-30). Search endpoint with `rating=pg-13`, `bundle=messaging_non_clips`, 30 results; we store the 200 px-wide rendition only (mobile data).
- The URL must match `media*.giphy.com`, enforced by a DB CHECK and the posting RPC.
- The picker appears only when a `gif_api_key` config value is set. "Powered by GIPHY" attribution is required.
- Rendered with `expo-image` (animated GIF support).

## Media
expo-image-picker, expo-image-manipulator (resize before upload), expo-document-picker (file attachments), expo-video + expo-video-thumbnails (native player), expo-file-system, expo-sharing (share PNG), react-native-webview (YouTube / animated avatars).

## Delivery and ops
expo-dev-client, expo-updates (OTA on the `preview` channel via GitHub Actions), expo-notifications + expo-device (push), expo-intent-launcher + expo-file-system (in-app APK updater), expo-web-browser, expo-linking, expo-apple-authentication + expo-crypto (Apple/Google sign-in).

## Dev
jest 30 + jest-expo (pure-logic tests), eslint 9 + eslint-config-expo, Maestro flows (`.maestro`, unverified).

## For Turnin specifically (additions to consider)
- File attachments are the core: expo-document-picker, expo-image-picker, expo-file-system upload progress, a PDF/doc preview via `react-native-webview` or `expo-sharing` (open in external viewer).
- Calendar/deadline reminders: expo-notifications local + server pushes.
- Skip GIPHY and the animated avatars at first; keep static DiceBear avatars (students with real names will mostly use a photo or initials).
