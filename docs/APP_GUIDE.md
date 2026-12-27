# Turnin app guide (`apps/mobile`)

For everyone building screens on top of the foundation. Read this once; every name below is a real export. Contract with the backend is `docs/ARCHITECTURE.md`; look and feel is `docs/DESIGN.md`.

Run: `cd apps/mobile && npm install && cp .env.example .env.local` (fill the public URL + anon key) `&& npx expo start` (press `w` for web). Checks before every commit: `npm run typecheck && npx expo lint && npm test`. Web build: `npx expo export -p web`. Node 22 (`.nvmrc`).

## 1. Layout and conventions
```
src/app/                  expo-router routes (thin: import a screen from features/)
src/features/<area>/      screens + building blocks per area
src/components/ui/        design primitives (import from '@/components/ui' barrel or the file)
src/components/shell/     sidebar, tab bar, bell (foundation-owned)
src/components/brand/     logo, login hero
src/lib/                  pure logic (+ __tests__), supabase client, auth, push, query
src/lib/api/              typed API wrappers + React Query hooks, ONE FILE PER AREA
src/providers/            auth, profile, toast, tour
src/theme/                tokens.ts, theme-provider.tsx, resolve.ts
src/types/db.ts           DB row types (DB agent owns; never edit)
```
Rules: no hard-coded colours/sizes/fonts in screens (tokens only); never use RN `Text` directly (use our `Text`); clients never write tables (RPC only); every list has loading/empty/error states; only ONE accent element per row; **no card inside card: use `ListGroup`/`Row`/`Section` (flat, edge-to-edge, hairline dividers); at most one `Card variant="feature"` per screen**; secondary options go in a `Sheet`; success = toast, `confirm()` only for destructive actions; `@/` alias = `src/`.

## 2. Route table (who replaces what)
Role shells live under real URL segments `student/` and `prof/` (not `(student)` groups) so `/home` is not ambiguous between roles: URLs are `/student/home`, `/prof/courses`, ... Admin users get the `prof` shell plus `/admin`. A student opening `/prof/*` (or vice versa) is redirected home.

| Route file (`src/app/...`) | URL | Screen file (`src/features/...`) | Owner area |
|---|---|---|---|
| `(app)/student/home.tsx` | `/student/home` | `student/StudentHomeScreen.tsx` | student |
| `(app)/student/courses.tsx` | `/student/courses` | `student/StudentCoursesScreen.tsx` | student |
| `(app)/student/agenda.tsx` | `/student/agenda` | `student/StudentAgendaScreen.tsx` | student |
| `(app)/student/community.tsx` | `/student/community` | `community/CommunityScreen.tsx` (shared with prof) | community |
| `(app)/student/profile.tsx` | `/student/profile` | `profile/ProfileScreen.tsx` | profile (DONE, foundation) |
| `(app)/prof/home.tsx` | `/prof/home` | `professor/ProfessorHomeScreen.tsx` | professor |
| `(app)/prof/courses.tsx` | `/prof/courses` | `professor/ProfessorCoursesScreen.tsx` | professor |
| `(app)/prof/reviews.tsx` | `/prof/reviews` | `professor/ProfessorReviewsScreen.tsx` | professor |
| `(app)/prof/community.tsx` | `/prof/community` | `community/CommunityScreen.tsx` | community |
| `(app)/prof/profile.tsx` | `/prof/profile` | `profile/ProfileScreen.tsx` | profile (DONE) |
| `(app)/course/[id].tsx` | `/course/:id` | student: `student/StudentCourseScreen.tsx`; professor: `professor/ProfessorCourseScreen.tsx` (route picks by role) | student / professor |
| `(app)/assignment/[id].tsx` | `/assignment/:id` | student: `student/StudentAssignmentScreen.tsx` (embeds codelab editor from `features/codelab`); professor: `professor/ProfessorAssignmentScreen.tsx` (`/assignment/new?course=<id>` opens the composer) | student + codelab / professor |
| `(app)/submission/[id].tsx` | `/submission/:id` | student: `student/MySubmissionScreen.tsx`; professor: `professor/SubmissionReviewScreen.tsx` (embeds `features/integrity` panels) | student / professor + integrity |
| `(app)/doubt/[id].tsx` | `/doubt/:id` | `doubts/DoubtScreen.tsx` | doubts |
| `(app)/group/[id].tsx` | `/group/:id` | `community/GroupScreen.tsx` | community |
| `(app)/notifications.tsx` | `/notifications` | `notifications/NotificationsScreen.tsx` | notifications |
| `(app)/doubts.tsx` | `/doubts?course=&assignment=` | `doubts/DoubtsScreen.tsx` (student board / professor inbox) | doubts |
| `(app)/doubt/new.tsx` | `/doubt/new?course=&assignment=` | `doubts/AskDoubtScreen.tsx` | doubts |
| `(app)/regrade/[submissionId].tsx` | `/regrade/:submissionId` | `doubts/RegradeRequestScreen.tsx` (student form / professor decision) | doubts |
| `(app)/regrades.tsx` | `/regrades` | `doubts/RegradesScreen.tsx` (queue + history) | doubts |
| `(app)/group/new.tsx` | `/group/new` | `community/NewGroupScreen.tsx` | community |
| `(app)/group/[id]/moderation.tsx` | `/group/:id/moderation` | `community/ModerationScreen.tsx` (moderators only) | community |
| `(app)/weekly-recap.tsx` | `/weekly-recap` | `notifications/WeeklyRecapScreen.tsx` | notifications |
| `(app)/similarity/[assignmentId].tsx` | `/similarity/:assignmentId?match=` | `integrity/SimilarityScreen.tsx` (professor: run check, matches, side-by-side, cohort heat) | codelab/integrity |
| `(app)/replay/[submissionId].tsx` | `/replay/:submissionId` | `integrity/ReplayScreen.tsx` (revision timeline replay) | codelab/integrity |
| `(app)/case/[id].tsx` | `/case/:id` | `integrity/CaseScreen.tsx` (student responds; professor resolves; route picks by role) | codelab/integrity |
| `(app)/admin.tsx` | `/admin` | `admin/AdminScreen.tsx` (route redirects non-admins) | admin |
| `login.tsx`, `auth-callback.tsx`, `onboarding.tsx`, `pending.tsx`, `profile-error.tsx`, `index.tsx`, `+not-found.tsx` | | `auth/*` | foundation (done) |

All files marked "TEMPORARY placeholder" in `features/` render an `EmptyState`; replace the component body, KEEP the file name and the named export (the route imports it). Screens read their params with `useLocalSearchParams<{ id: string }>()`. Add new routes by creating a file under `src/app/(app)/` (see 6).

## 3. Theme and tokens (`@/theme/tokens`, `@/theme/theme-provider`) - design v3, ElevenLabs look (see `docs/DESIGN.md`)
- `useTheme()` -> `{ colors, name: 'light'|'dark', pref: 'system'|'light'|'dark', setPref, accent, setAccent }`. Default pref = light. Persisted in AsyncStorage keys `turnin.theme_pref`, `turnin.accent`; the server profile (`theme_pref`, `accent_theme`) overrides after sign-in (ProfileProvider). A stored old accent id (`indigo`, `blue`-era ids, ...) that is no longer valid is ignored and falls back to black.
- `colors`: `bg surface surface2 border divider text text2 muted accent onAccent accentInk accentSoft link ok warn danger onDanger scrim` and `colors.status.{draft,submitted,late,graded,missing,returned,excused}`. Light: eggshell page `#FDFCFC`, `surface2 #F5F3F1` for fields/chips/hover, hairline `border`/`divider`. `accent` is a FILL (black in light, white in dark; text on it = `onAccent`); `accentInk` is accent as text/icon (same as `text` for the default theme); `accentSoft` is the faint tint for the active nav pill / hover; `link` is brand blue for links and focus. All text/accent pairs are contrast-tested (>= 4.5:1) in `src/lib/__tests__/tokens.test.ts`. (Brand colours are used as text-safe inks so they pass 4.5:1, e.g. `warn` `#B54500`, `muted` `#6E6E6E`.)
- Accents: `ACCENT_IDS` = black (default), blue; `accentThemes[id].label`; `buildPalette(mode, accent)`; `DEFAULT_ACCENT`.
- **Course colours**: `courseColors[mode][id]` = `{ id, solid, soft, ink, onSolid }` for the 7 ElevenLabs brand ids blue red orange green teal purple sky (legacy ids amber/pink/... map to the nearest). `solid` = dot/avatar fill (never a banner), `soft` = pale tint, `ink` = text/icon colour on the page, `onSolid` = text colour ON `solid` (white or near-black, whichever contrasts). `courseColor(key, mode)` accepts a colour id, a hex (snaps to the nearest, so `CoursesRow.color` works), a number (palette index) or any string such as a course id (stable hash); `useCourseColor(key)` (theme-provider) does the same for the current mode.
- Helpers: `withAlpha(hex, a)`, `contrast(a, b)`. Constants: `radius {card 16, feature 16, field 12, thumb, media, bar, sheet 16, pill}`, `space {xs 4 .. xxl 32}`, `TOUCH` (44), `GUTTER` (16 narrow), `GUTTER_WIDE` (24), `SECTION_GAP` (24), `BREAKPOINT_WIDE` (900), `CONTENT_MAX {narrow 720, reading 720, default 1200, wide 1200}`, `typeScale {caption 12, meta 13, body 15, rowTitle 17, section 17, sheetTitle 20, screenTitle 28, hero 40}`, `fonts` (Inter only: regular/medium/semibold/bold; `display`/`displayBold` are aliases of Inter 700, there is no serif).
- Web gets keyboard focus rings, thin scrollbars and selection colours automatically (ThemeProvider injects them).

## 4. Primitives (`@/components/ui`, barrel in `index.ts`)
**Text** (`text.tsx`): `<Text variant="body|meta|caption|rowTitle|section|sheetTitle|screenTitle|hero" size weight="light|regular|medium|semibold|bold" color="text|text2|muted|accentInk|onAccent|danger|ok|warn|status.late..." lineHeight align />`. All Inter; `serif` prop is a deprecated no-op. `section` = 18/500, `screenTitle` = 32/300 with -0.02em tracking (`semibold`/`bold` render as Medium 500: no heavy weights). `<Tag>` = 13/500 muted label (no uppercase).

**Button** (`primitives.tsx`): `{ label, onPress, variant: 'primary'|'secondary'|'ghost'|'danger', icon, loading, disabled, compact, full }` (pill, 44 px min, scale .98 press, web hover; `primary` = black pill, `secondary` = surface2 pill with hairline ring, `danger` = solid red pill). `IconButton { icon, label (required), onPress, badge?: number|boolean }`. `Chip { label, selected, onPress, icon }` (pill 32 px, selected = black pill), `Card { variant: 'flat'|'feature', bleed, onPress }` (**flat = no fill, no border, no padding**, just a grouping view; `feature` = the single filled surface2 block per screen, 16 radius/padding; `bleed` = edge to edge), `Switch`, `Badge { label, tone, icon }`, `Divider { inset }`, `Note`, `tick()` (haptic), `HAIRLINE`, `PadContext` (current screen side padding; set by ScreenScaffold).

**Layout** (`layout.tsx`):
- `useBreakpoint()` -> `{ width, height, name: 'narrow'|'wide', isWide, isNarrow }` (narrow < 900, wide >= 900; pure `breakpointFor(width)` in `@/lib/layout`).
- `ScreenScaffold { title, subtitle, back, onBack, right, tabRoot, children, scroll=true, refreshing, onRefresh, footer, width: 'wide'|'narrow'|'full', gap=32, contentStyle, bare }` is THE root of every screen: white page, safe areas, `ScreenHeader`, content filling the width beside the sidebar up to 1100 px (`wide`, default), ~640 px for forms/reading (`narrow`), unlimited for editors/two-pane work areas (`full`). Old values `reading` (= narrow) and `default` still work. Also: pull-to-refresh, keyboard avoidance, sticky `footer` (put the Submit button there; this is the allowed second surface). Use `tabRoot` on the 5 tab screens and `back` on detail screens. `right` = ONE action (`IconButton` or compact `Button`). Pass `scroll={false}` when the child is a `FlatList`. Side padding is 24 narrow / 48 wide and is exposed through `PadContext`.
- `ScreenHeader` (alias `AppBar`) `{ title, subtitle, back, onBack, right }`: 28/700 left aligned (22 on narrow detail screens).
- `SectionHeader { title, action: {label,onPress}, count }` (17/700 + text action), `ListGroup { bleed=true }` (rows edge to edge with inset hairline dividers; no fill/radius), `Section { title, action, count, card=true, footer }` = `SectionHeader` + `ListGroup` (use `card={false}` for free-form content, gap 12). There is no card surface any more despite the prop name.
- `Row { title, secondary, icon | avatar:{name,code} | color | leading, trailing, value, onPress, chevron, danger, disabled, selected }`: leading mark, title, ONE secondary line, ONE trailing item. `color` (course id / colour id / hex / index) renders a small `CourseDot` as the leading mark when there is no icon/avatar (icons are always 16 px muted, no discs).
- `Tabs { tabs: [{key,label,count?}], value, onChange }` (`tabs.tsx`): plain underlined text tabs, scrolls sideways.
- `CourseBanner { title, code, term, color, right, children, compact }`, `CourseDot { color, size }`, `CourseTile { color, label, size }` (`course.tsx`): `CourseBanner` is a quiet header (8 px course dot + `CODE · term`, big light title, no coloured slab); `CourseDot`/`CourseTile` are the colour marks.
```tsx
<ScreenScaffold title="Courses" tabRoot right={<IconButton icon={Plus} label="Join course" onPress={join} />} onRefresh={q.refetch} refreshing={q.isRefetching}>
  <Section title="This term">
    {courses.map(c => <Row key={c.id} title={c.title} secondary={`${c.code} · ${c.owner_name}`} color={c.color}
        onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} />)}
  </Section>
</ScreenScaffold>
// course page: <CourseBanner title code term color /> then <Tabs .../> then sections
```
Wide screens: use two panes yourself with `isWide` (`flexDirection: isWide ? 'row' : 'column'`, left list `width: 360`, right detail `flex: 1`) and `width="wide"`/`"full"`.

**Migration rule: no card inside card.** Replace `<View style={{backgroundColor: colors.surface, borderRadius: radius.card, padding}}>` blocks with `Section`/`ListGroup`/`Row`, or plain content on the page under a `SectionHeader`. `colors.surface` equals the page background in light mode, so such boxes are invisible there anyway; use `Card variant="feature"` (surface2) only for the one highlighted block per screen.

**Feedback** (`feedback.tsx`): `EmptyState { title, message, icon, action, compact }`, `ErrorState { error | message, onRetry }`, `Loading`, `Skeleton { width, height, round }`, `SkeletonRows { count }`, and `QueryBoundary { q: useQueryResult, isEmpty, empty, skeleton, children(data) }` which renders loading -> skeleton, error -> ErrorState with retry, empty -> your EmptyState, else your content.

**Forms** (`forms.tsx`): `Field { label, hint, error, required }` wrapper; `TextField { label, value, onChangeText, placeholder, error, hint, required, secure, leadingIcon, trailing, code, keyboardType, inputMode, autoCapitalize, maxLength, onSubmitEditing, inputRef }`; `TextArea { ..., minLines }`; `SearchField { value, onChangeText, placeholder }`; `Segmented { options:[{value,label}], value, onChange }` (a filter, not an action). `DateTimeField { label, value: ISO|null, onChange(iso|null), minimum: Date, clearable, error }` works on web (datetime-local), Android (dialogs), iOS (sheet). `FilePickerRow { items, onPick, onRemove, mimeTypes, label }` + hook `useAttachmentUploader` (section 5).

**Overlays**: `Sheet { visible, onClose, title }` + `SheetAction { label, icon, subtitle, selected, danger, onPress }` (bottom sheet; centred 560 px panel on wide; Escape closes). `confirm(title, message, { confirmLabel, destructive })` -> `Promise<boolean>`; `showAlert(title, message, buttons)` (themed `Alert.alert`). Dialogs close on Escape; Enter confirms non-destructive ones. `useToast()` (provider) -> `{ show(msg, tone?), success(msg), error(msg) }`.

**Icons**: lucide only, `size` 16 (14 inline, 18 max in nav/headers), `strokeWidth={1.5}`, colour `muted`/`text2`; never in a tinted disc. **Display**: `Avatar { name, code, size, color? }` (`color` = course colour for initials-on-colour; code = `db:<style>:<seed>` or null -> initials), `StatusPill { status: MyStatus, label?, compact }` (colour + icon + label), `ProgressRing { progress 0..1, size, color, children }`, `CountdownLabel { iso, prefix }` (live "Due in 3h" / "Overdue by 2d", coloured), `Markdownish { text }` (bold/italic/code/lists/headings/links; never HTML).

**Motion** (`motion.tsx`; design v3 = fade + 10 px rise 450 ms, 60 ms stagger, press scale .98 in 150 ms, no springs; `EASE` = cubic-bezier(.22,1,.36,1), `motion` tokens in `theme/tokens.ts`): `APressable` + `useSquish()`, `useBump(trigger)`, `FadeRise { index }`, `useHover()`, `isHovered(state)`, `useReducedMotion()`, `USE_NATIVE_DRIVER` (false on web). All kits skip animation when the OS asks for reduced motion. Always pass `useNativeDriver: USE_NATIVE_DRIVER` in your own `Animated` calls.

**Shell** (`components/shell`): `Sidebar` (wide, 240 px: logo + wordmark + bell, nav pills with a `surface2` pill for the active item, course list with `CourseDot`s, profile menu at the bottom) and `makeTabBar(role)` (narrow bottom tabs, 16 px icon + label, active = `surface2` pill). **Feature components**: `AvatarPickerSheet { visible, onClose, current, name, onPick(code|null) }`, `EditProfileSheet`, `Logo { size, tile, color, markColor }` (check-in-tray mark), `NotificationBell`, tour (section 8).

Accessibility checklist for new components: `accessibilityRole` + `accessibilityLabel` on every Pressable, 44 px targets (`TOUCH`), state conveyed by icon/text not colour alone, `accessibilityState` for selected/disabled/busy, errors in `Field` (role alert).

## 5. API layer
Client: `@/lib/supabase` exports `supabase` (default schema `turnin`), `supabaseRaw` (SAME instance; use for `.storage` and `.functions`), `isSupabaseConfigured`, `SUPABASE_URL`, `DB_SCHEMA`. Env: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (`.env.local`, never committed; EAS reads them from its environments; CI from repo variables).

`@/lib/api/core`:
- `rpc<T>(name, args)`: `turnin.<name>`; args use SQL names with `p_` prefix; throws `ApiError`.
- `view(name)`: `supabase.from(name).select('*')` query builder (chain `.eq().order().limit()`), then `readRows<T>(q)` / `readOne<T>(q)` to await with error normalisation.
- `invokeFn<T>(name, body)`: edge function with the user JWT (e.g. `invokeFn('turnin-code', {...})`).
- `uploadAttachment({ scope: 'submission'|'assignment'|'post'|'doubt'|'group', ref, file: PickedFile, onProgress, signal })` -> attachment id (ready). Pipeline: `create_upload_slot` -> XHR upload with progress -> `turnin-finalize`. `PickedFile = { name, mime, size, uri?, blob? }` (native: `uri`; web: `blob`).
- `signedUrl(bucket, path)`; in `@/lib/api/files`: `useAttachmentUrl(att)`, `openAttachment(att)`, type `AttachmentRef`.
- `normalizeError(e)` -> `ApiError { message (human), appCode (stable code | null), status }`.

Uploads in a screen:
```tsx
const up = useAttachmentUploader({ scope: 'submission', ref: assignment.id, limits: { allowedExt: settings.allowed_ext, maxFiles: settings.max_files, maxBytes: settings.max_mb * 1048576 } });
<FilePickerRow items={up.items} onPick={up.add} onRemove={up.remove} />
<Button label="Save" disabled={up.busy} onPress={() => saveDraft.mutate({ attachmentIds: up.ids })} />   // p_attachment_ids
```
`lib/files.ts`: `pickDocuments`, `pickImages`, `isAllowedExt`, `validatePick`, `guessMime`.

Errors: `@/lib/errors`: `errorMessage(e)` (code -> human copy in `ERROR_MESSAGES`), `errorCode(e)`, `ApiError`, `isRetryable`. ADD new RPC error codes to `ERROR_MESSAGES` (never write copy in screens). Handle expected business errors by code: `if (errorCode(e) === 'deadline_passed') ...`.

Existing hooks: `lib/api/profile.ts`: `useMe()` (`v_me` row or null before onboarding), `useCompleteOnboarding()`, `useUpdateProfile()` (optimistic), `registerPushToken`, `claimRoster()`. `lib/api/courses.ts`: `useCourses({ includeArchived })`, `useCourse(id)`. `lib/api/roster.ts`: see 9. `lib/api/badge.ts`: `useUnreadCount()`. From providers: `useAuth()` -> `{ session, loading }`; `useProfile()` -> `{ me, loading, error, refetch, claim }` (`me.role`, `me.status`, `me.is_admin`, ...).

### Add a query hook (pattern)
```ts
// src/lib/api/assignments.ts   (your area's file)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { readRows, rpc, view } from '@/lib/api/core';
import { keys, useRealtimeInvalidate } from '@/lib/query';
import type { AssignmentRow } from '@/types/db';

export const assignmentKeys = { list: (courseId: string) => ['assignments', courseId] as const, one: (id: string) => ['assignment', id] as const };

export function useAssignments(courseId: string | undefined) {
  useRealtimeInvalidate('assignments', [['assignments', courseId ?? '']], { filter: `course_id=eq.${courseId}`, enabled: !!courseId });
  return useQuery({
    queryKey: assignmentKeys.list(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: () => readRows<AssignmentRow>(view('v_assignments').eq('course_id', courseId!).order('due_at', { ascending: true })),
  });
}

export function useSubmit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assignmentId: string) => rpc<{ receipt_hash: string }>('submit', { p_assignment: assignmentId }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['assignments'] }); void qc.invalidateQueries({ queryKey: keys.agenda }); },
  });
}
```
Use in a screen: `const q = useAssignments(id); <QueryBoundary q={q} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No assignments yet" />}>{(d) => ...}</QueryBoundary>`; mutations: `try { await submit.mutateAsync(id); toast.success('Submitted') } catch (e) { toast.error(errorMessage(e)) }`.

Query client (`@/lib/query`): `queryClient` (staleTime 15 s, retries only network errors), `keys` (shared keys: me, courses, course(id), roster(courseId), notifications, unread, agenda, myStats, ...; add your own `xKeys` in your api file), `useRealtimeInvalidate(table, queryKeys[], { filter, enabled })` (Postgres changes on `turnin.<table>`; degrades silently if the table is not published to Realtime or the client lacks SELECT: always keep pull-to-refresh). Focus/online managers are wired (app foreground on native, tab visibility on web).

## 6. Add a route
1. Create `src/app/(app)/thing/[id].tsx` (or `thing.tsx`):
```tsx
import { ThingScreen } from '@/features/area/ThingScreen';
export default ThingScreen;
```
2. Screen: `export function ThingScreen() { const { id } = useLocalSearchParams<{ id: string }>(); return <ScreenScaffold title="..." back>...</ScreenScaffold>; }`.
3. Navigate: `router.push({ pathname: '/thing/[id]', params: { id } })` (typed routes; regenerate types with `npx expo start` or `npx expo export -p web`). Detail routes inherit the sidebar on wide screens automatically (AppShell in `(app)/_layout`). Modals/forms: use `Sheet`, or a route with `options={{ presentation: 'modal' }}` registered in `(app)/_layout.tsx`.
Guards already in place: signed out -> `/login`; no profile -> `/onboarding`; professor pending / rejected / suspended -> `/pending`; profile failed to load -> `/profile-error`; wrong-role shell -> redirect to own home. Do not re-implement them.

## 7. Loading, empty, error (required for every list/detail)
Use `QueryBoundary` (above) or hand-roll: `isLoading` -> `SkeletonRows`/`Skeleton` shaped like content; `isError && !data` -> `ErrorState onRetry={q.refetch}`; empty -> `EmptyState` with a next action (a button when the user can create something). Pull-to-refresh: `<ScreenScaffold onRefresh={() => q.refetch()} refreshing={q.isRefetching}>`.

## 8. Tour, push, links
- Coachmark tour (4 steps: home, courses, bell, profile): `useTour().start()` replays; `useTourTarget(id)` returns a ref to attach (`<View ref={ref} collapsable={false}>`). Shown once after first sign-in (`AsyncStorage turnin.tour_seen`).
- Push: `registerForPush()` runs for active users on native (needs EAS projectId in app.json: run `eas init`); tapping a push goes to `routeForRef(data.ref)` (`@/lib/links`: assignment/quiz, submission/regrade, doubt, course/post/roster, group; else `/notifications`). Use `routeForRef(n.ref)` for in-app notification taps too.

## 9. Auth, roster enrollment, onboarding
- `/login`: email one-time code (`sendEmailCode`/`verifyEmailCode`), phone one-time code with country-code picker (`sendPhoneCode`/`verifyPhoneCode`, E.164), Google (everywhere), Apple (iOS). **Operator setup:** phone sign-in needs an SMS provider (Twilio / MessageBird / Vonage / TextLocal) enabled in Supabase Auth > Providers > Phone; email codes need the email template to include `{{ .Token }}` (Auth > Email Templates), and Google needs the OAuth client + redirect URLs `turnin://auth-callback` and `<web origin>/auth-callback` allow-listed.
- `claim_roster()` runs once per sign-in in `ProfileProvider` BEFORE any routing (so roster students land in their courses), again via `useProfile().claim()` right after onboarding; joined courses invalidate `keys.courses`/`keys.agenda` and toast "You were added to N courses".
- Onboarding: two steps (role choice, then name, roll no for students, avatar sheet). If the server answers `domain_not_allowed` the screen shows "Ask your professor to add your email or phone to the class roster" with Check again / Sign out. Professors may be `pending` (approval) -> `/pending`.
- Roster helpers (`@/lib/roster`, pure + tested): `normalizeEmail(s)`, `normalizePhone(s, defaultDial='+91')` (E.164 or null), `parseRosterCsv(text, { defaultDial, requireRoll })` -> `{ rows: (RosterRow & {line})[], errors: [{line, reason, raw}], hadHeader, columns, delimiter }` (header detection in any column order, quotes, BOM, `, ; tab |`, Excel TSV, duplicate detection, 2000-row cap), `rosterRowsForRpc(rows)`. Countries for pickers: `@/lib/countries` (`COUNTRIES`, `DEFAULT_COUNTRY`).
- Roster API (`@/lib/api/roster`): `useRoster(courseId)` (`v_roster`: id, course_id, roll_no, full_name, email, phone, status invited|joined|removed, user_id, added_at, joined_at), `useAddRosterStudent()` (`{ course_id, roll_no, full_name, email, phone }`), `useImportRoster()` (`{ course_id, rows }` -> `{ added, updated, skipped, errors:[{row,reason}] }`), `useUpdateRosterEntry()`, `useRemoveRosterStudent()`. The professor screen flow: textarea/file -> `parseRosterCsv` -> preview table with `errors` -> `useImportRoster().mutateAsync` -> toast with counts.

## 10. Tests
- Pure logic goes in `src/lib/` with tests in `src/lib/__tests__/*.test.ts` (jest-expo preset, `@/` alias, `jest.setup.js` mocks AsyncStorage). Do NOT import `@/lib/supabase`/`@/lib/api/core` from a pure test (Node 20 lacks WebSocket; keep pure helpers free of the client, as `lib/files.ts` and `lib/roster.ts` are). `npm test`.
- Put things worth testing (parsers, mappers, validators, date maths, risk wording) into pure functions first. SQL tests live in `supabase/tests`.
- Gate before commit: `npm run typecheck`, `npx expo lint`, `npm test`; CI (`.github/workflows/mobile-ci.yml`) also runs `npx expo export -p web`.

## 11. Formatting helpers (`@/lib/format`)
`dueLabel(iso)` ("Due in 3h", "Overdue by 2d", "Due now"), `dueTone`, `timeLeft`, `dayLabel`, `timeLabel`, `dayTimeLabel`, `dateTimeLabel(iso)`, `relativeTime`, `formatBytes`, `formatScore(score, points)` ("18/20"), `percent(0..1)`, `initials`, `plural(n, 'course')`, `compactNumber`. Status mapping: `@/lib/status` (`MyStatus`, `statusMeta`, `STATUS_PRIORITY`). Date inputs: `@/lib/datetime`. Markup parser: `@/lib/markdownish`.

## 12. Brand, build, release
`python3 scripts/make-icons.py` (Pillow) regenerates icon/adaptive/splash (light + dark)/favicon/logo.svg into `apps/mobile/assets/images`: a solid black tile with a white check dropped into a tray. `app.json`: adaptive icon background `#0A0A0A`, splash `#FDFCFC` / dark `#0A0A0A` (with `splash-icon-dark.png`). App ids: `com.turnin.app`, scheme `turnin`. `app.json` has no EAS project id: run `eas init` once (adds `extra.eas.projectId` + `updates.url`), set repo secret `EXPO_TOKEN`, repo variables `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_ANON_KEY` (and the same two as EAS environment variables `development|preview|production`). `mobile-update.yml` publishes OTA updates to the `preview` channel on every push to main touching `apps/mobile`. Native changes (plugins, SDK, version bump) need a new build.

## 13. Doubts, regrades, community, notifications, engagement (exports)
- Embed a doubt board: `<EmbeddedDoubtBoard courseId assignmentId? staff />` (`features/doubts/DoubtBoard`). Deep links: `/doubts?course=<id>&assignment=<id>`, `/doubt/new?course=&assignment=`, `/doubt/:id`, `/regrade/:submissionId` (students: request form; professors: decision form), `/regrades`. `askDoubtHref(courseId?, assignmentId?)` builds the href.
- Engagement widgets (`features/engagement`, all self-fetching, every prop optional): `<StreakCard current? best? onPress? />`, `<ProgressRings onTimeRate? (0..1) avgScorePct? (0..100) progress? (0..1) />` (progress defaults to the mean of `v_course_progress`), `<WeeklyRecapCard />` (opens `/weekly-recap`, hidden when empty).
- Shared: `components/attachment-list` (`<AttachmentList items={row.attachments} />`), `lib/use-debounced`, `lib/use-now`, `lib/use-submit-shortcut` (Ctrl/Cmd+Enter on web).
- Realtime: doubts use the identity-free `doubt_events` feed (not `doubts`/`doubt_replies`); notifications use `notifications`. Pull-to-refresh stays everywhere.
- Push preferences are per category, stored on the device (`turnin.push_prefs`), applied to foreground banners in `lib/push.ts`; the inbox always lists everything.
- Notification `regrade` refs carry the regrade REQUEST id: `routeForRef` returns `/regrades`; the inbox resolves it to `/regrade/:submissionId`.
- Updated to DB follow-ups: professors mark/unmark any reply as the answer (`mark_answer`, button on each reply); tombstones use `v_mod_log.target_ref` exactly; banned members come from `v_group_members.is_banned` (moderators see and can unban them); the regrade form uses `v_regrade_windows` (`window_ends_at`, `can_request`, `has_open_request`).

## 14. Code lab, editor and integrity (exports)
- Editor in an assignment: `<CodeLabPanel assignment submission onSubmitted(receipt) readOnly? onUnsubmitted? />` (`@/features/codelab/CodeLabPanel`, named and default export). Handles files, language, stdin, run, visible tests, submit sheet (hidden tests and receipt), draft autosave (RPC `save_draft` plus a local backup), editor telemetry, deadline lock. Professors preview with `<CodeTestBench assignmentId languages? starterFiles? />` (needs a saved assignment).
- Typed-answer fields: `GuardedTextArea` and `useEditorTelemetry(assignmentId, { enabled?, getContent? })` from `@/features/codelab/guarded-text`. On web it blocks paste, drop and bulk insertion with DOM guards; on native it rejects and reverts jumps larger than 12 characters. It deters and records; the server flags and the professor decides.
- The editor is CodeMirror 6 bundled into one self-contained HTML (`editor-html.generated.ts`, no network, strict CSP). Web hosts it in a sandboxed iframe, native in a locked-down WebView, both through the same typed postMessage bridge (`host-channel.ts`). After changing anything in `features/codelab/editor-src`, run `npm run build:editor` in `apps/mobile` and commit the regenerated file.
- Paste policy comes from `assignment.settings.paste_policy === 'block'`. Telemetry goes through `start_editor_session`, `log_editor_events` and `save_revision` (batched, retried, queued offline).
- Integrity: `<IntegrityPanel submissionId />` (`@/features/integrity/IntegrityPanel`) shows the risk badge, plain-language reasons, stats, revision replay and matches. Matched ranges map to files with `integrity/ranges.ts` (same joining rule as `_shared/similarity.ts`).
- `@/features/codelab/use-latest` gives an always-current ref (updated after commit) for timers and listeners; the React compiler lint forbids writing `ref.current` during render.


## UI shell (v3.1)
- Navigation: sidebar on wide screens, left drawer (hamburger) on narrow ones; no tab bar. Nav structure lives in `components/shell/nav.ts` (`navSections`), rendered by `NavContent`.
- `ScreenScaffold` props: `right` (one contextual icon), `menu` (⋮ items: `{label, icon, onPress, disabled, danger, hint}` or `{ separator: true }`), `panel` (`{title, icon?, children, actions?, defaultOpen?, badge?, open?, onOpenChange?}`: right drawer, docked on wide).
- Use `confirm()` for destructive confirmations (renders `Dialog`), `Dialog`/`Stepper` for multi-step flows, `SidePanel` instead of `Sheet` for filters and settings, `SelectField` for choices, `ToggleRow`/`Switch` for settings.
- UI harness flags (preview builds only): `?drawer=left`, `?panel=open`, `?menu=open`, `?dialog=confirm|steps`.
- Home (both roles): `features/home/*` shared parts; professor home = summary, quick actions, Needs attention (grade, doubts, regrades, integrity cases; all-zero collapses to one calm line), This week strip + due list, courses and recent activity in the right rail, and a numbered first-run guide for a new professor. Student home = next up, week strip, courses, recent feedback, doubts.
- Preview roles for the home states: `--role prof-zero` (nothing waiting), `prof-new` (no courses), `student-idle` (nothing due).
- Profile: appearance (theme select, accent option cards) and notification toggles live in its right panel; Android shows "Check for updates".
