# Turnin design system v3 (ElevenLabs look) + v3.1 compact shell (Google AI Studio sizing)

Goal: the calm, minimal look of https://elevenlabs.io: eggshell paper, near-black ink, solid colours, hairline rings instead of shadows, lots of whitespace, small thin icons. v3 replaces the v2 Classroom colour system, bold type, big icons and spring motion; the **structural rules in section 1 and the layout patterns in section 5 are unchanged**. No UI kit: our own primitives on **lucide** icons and `Animated`, all values from `theme/tokens.ts`.

## 1. Rules (apply to every screen)
1. **Flat, not cards.** The page itself is the surface. No card inside a card, no bordered boxes around sections. Content sits on the page background; separate things with whitespace, a section heading and hairline dividers. Allowed containers: (a) a list group = full-bleed rows with an inset 1 px divider, (b) one "feature surface" per screen at most (e.g. the sticky submit bar, a colour banner), (c) sheets/dialogs.
2. **Edge to edge.** Lists and banners run to the screen edge on narrow screens. On wide screens the content area fills the space beside the sidebar up to ~1200 px (not a 720 px strip) and uses **two panes** where it fits (list | detail, instructions | work area).
3. **One accent per row.** A row has a leading mark (course colour dot/avatar/icon), a title, one secondary line, and one trailing item (status pill or value or chevron). Never more.
4. **Big calm headers.** Screen title 32/300 (Inter Light, tracking -0.02em), left aligned, with the primary action as a single icon or pill on the right. Section titles 18/500. No uppercase captions, no heavy weights.
5. **Secondary options live in bottom sheets** (filters, sort, more actions), never inline clutter. Rare actions are icon-only.
6. **No duplicated information** on a screen (e.g. the due time appears once).
7. **Motion is subtle**: fade + rise on mount, scale .98 on press, no springs or bounce, no decoration; respect reduced motion.
8. **Every state designed**: loading skeleton rows, empty state with an icon and one action, error with retry.
9. Touch targets 44 px, text contrast >= 4.5:1, status never by colour alone (icon + label).

## 2. Typography
**Inter only** (300, 400, 500). ElevenLabs' display face (Waldenburg) is proprietary, so display headings are **Inter Light**. `semibold` and `bold` map to Medium (500): no bold-heavy headings anywhere. Scale: 12 caption, 13 meta / labels (500), 15 body, 15/500 row title, 18/500 section title, 20/400 sheet title, **32/300 screen title** (tracking -0.02em), 40-48/300 hero. Sizes >= 24 in light/regular get -0.02em tracking automatically. Numbers (marks, %) 500. Monospace only inside the code editor. No uppercase letter-spaced captions.

## 3. Colour (ElevenLabs only; light + dark)
Colour is monochrome; brand colours appear only as small marks. **Primary actions are black (white in dark mode), never blue.**
Light: bg `#FDFCFC` (eggshell), surface `#FDFCFC`, surface2 `#F5F3F1` (inputs, chips, hover), border `#E0DFDD`, divider `#EBE8E4`, text `#0A0A0A`, text2 `#404040`, muted `#6E6E6E` (brand muted is `#737373`, which is 4.3:1 on surface2; this value passes 4.5:1 everywhere), accent (button fill) `#0A0A0A`, onAccent `#FFFFFF`, accentSoft = 6% black (active nav pill, hover), link `#0A59D2`, scrim rgba(10,10,10,.4).
Dark: bg `#0A0A0A`, surface `#121212`, surface2 `#171717`, border `#262626`, divider `#1D1D1D`, text `#FAFAFA`, text2 `#D4D4D4`, muted `#A3A3A3`, accent `#FAFAFA` with onAccent `#0A0A0A`, accentSoft = 10% white, link `#5B9BFF`.
**Brand colours** (the only colours): blue `#0A59D2` (links, focus ring, info), red `#F41A2F` (danger, late/missing), orange `#FF4704`, green `#76B900`, teal `#00CCBC`, purple `#635BFF`, sky `#2B7FFF`. Text-safe inks (>= 4.5:1) are used whenever a colour is text or an icon: light danger `#D8132A`, ok `#4A7A00`, warn `#B54500`; dark ones are lightened (`#FF6B78`, `#8FCB1F`, `#FF7A3D`). Use them for: course identity dots, status icons, links and the focus ring. Never as large fills, never as tinted backgrounds or icon bubbles.
**Course colours** (`CourseColorId`): blue, red, orange, green, teal, purple, sky; each has `solid`, `soft`, `ink`, `onSolid`. Old Classroom ids (amber, pink, indigo...) map to the nearest brand colour. A course is identified by a **8 px dot**, never by a coloured slab.
**Status** (always icon + label): the icon carries the colour, the label is neutral text on a quiet hairline pill. draft muted, submitted blue, late orange, graded green, missing red, returned orange, excused purple.
**Accent themes** (user selectable, `AccentId`): `black` (default; white in dark mode) and `blue` (brand blue fills for buttons/selection). Stored ids from earlier versions are ignored.

## 4. Shape and space
Radius: **pill 999 for buttons, chips, tabs, nav items and status**, **16 for cards/panels/feature surface**, **12 for inputs and sheet rows**, 20 for sheets and dialogs. **No drop shadows**: surfaces are separated by hairline rings (`border` 1 px) and dividers. Row height 52-60. Side padding **24 narrow / 48 wide**, section gap 32, page max width 1100 (forms 640).

## 3b. Icons
lucide, **16 px by default** (14 inline in text and pills, 18 maximum in nav/sidebar/headers), `strokeWidth` 1.5, colour muted or text. No tinted icon bubbles/discs, no large icons in rows or empty states (empty states use one 20 px muted icon). The Row leading mark is a 16 px muted icon or an 8-10 px course dot. The app icon is a solid black tile with a white check dropped in a tray (`scripts/make-icons.py`, `components/brand/logo.tsx`).

## 3c. Motion
Subtle and short. Mount: fade + translateY 10 px up, 450 ms, `cubic-bezier(.22, 1, .36, 1)` (`EASE`), stagger 60 ms per item (max 8) via `FadeRise index`. Press: scale .98, 150 ms (`useSquish`), no spring. Sheets slide up 360 ms with the same easing. Toasts fade + 8 px drift. No parallax, no looping decoration. Everything honours the OS reduce-motion setting. Tokens: `motion` in `theme/tokens.ts`.

## 5. Layout patterns
- **Wide (>= 900 px)**: left sidebar (icons + labels, course list with colour dots, profile at the bottom), content area full width. Master/detail where it fits.
- **Narrow**: bottom tab bar, full-bleed lists, sticky bottom action bar for the primary action (Submit, Save).
- **Course page**: quiet `CourseBanner` (8 px course dot + `CODE · term`, then the big light title), then tabs (Stream, Assignments, People/Roster, Doubts, Grades) as plain text tabs with a 1.5 px underline on the active one.
- **Assignment page (student)**: wide = left pane instructions + meta, right pane the work area (editor/answer/quiz); narrow = meta line, instructions, work area, sticky submit bar. The code editor gets the width (>= 60% on wide); console/tests sit under it or in a right panel, never squeezing the editor below 480 px.
- **Lists** (assignments, submissions, doubts, notifications, members): one row component, 1 px inset divider, tap target = whole row.
- Forms: 13/500 label above the field, 12 px radius, `surface2` fill with a hairline ring (darkens to `text` on focus), error text below. Auth and onboarding are one centred column (max 380-400): logo + wordmark top-left like the website nav, a large light heading, one full-width black pill primary, an `or` hairline divider, quiet secondary pills. Onboarding is two steps (role, details) with outlined radio choices.
- **Shell**: sidebar 240 px: logo + wordmark + bell, then pill nav items (16 px icon + 14/500 text; active = `surface2` pill with black text), course dots, account row at the bottom, all separated by whitespace and one hairline. Narrow: 5 tabs, 16 px icon over an 11 px label, active = `surface2` pill.

## 6. Primitives (components/ui)
Same export names and props as v2 (screens depend on them), re-skinned:
- `Button` variants: `primary` (accent pill, 44 px, 14/500), `secondary` (surface2 pill with hairline ring), `ghost` (text, hover tint), `danger` (solid danger pill). Icons 16 px. `compact` = 36 px.
- `Chip` pill 32 px, selected = black pill. `Badge` and `StatusPill` = quiet hairline pills with a coloured 12 px icon. `Segmented` = pill track with a raised selected pill.
- `TextField`/`TextArea`/`SearchField` 44 px, 12 radius, hairline ring. `Tabs` = text + thin underline. `Sheet` 20 radius, hairline top ring; `SheetAction` has an optional `leading` node. `Toast` = dark pill with a 16 px icon. `Avatar` initials on a neutral disc (or a brand course colour when `color` is set).
- `Card` flat container; `variant="feature"` = surface2 + hairline ring + 16 radius + 20 padding (one per screen).
- `Row`/`ListGroup`/`Section`/`SectionHeader`/`ScreenHeader`/`ScreenScaffold`, `CourseBanner` (quiet header), `CourseDot`, `CourseTile` (28 px letter tile, pickers only), `EmptyState`/`ErrorState` (one small icon, no bubble), `Skeleton`/`SkeletonRows`, `ProgressRing` (3 px stroke, black progress).

## 7. v3.1 compact shell (AI Studio sizing; supersedes the sizes, tab bar and sheet rules above)
- **Sizes**: body 14/400, row titles 14/500, labels 12-13, section title 16/500, dialog/sheet/top-bar title 17-18/400, content heading 28/300 (hero 48 only on wide tab roots). Icons 16 px (18 in nav/top bar), strokeWidth 1.5. Rows 40 (nav rows 36), pill buttons 40 (compact 32), fields 40, radius 12 fields/menus, 16 cards, 20 dialogs. Tokens: `SIZE`, `DRAWER_MAX`, `typeScale` in `theme/tokens.ts`.
- **Navigation**: no bottom tab bar. Narrow = 52 px top bar (hamburger or back, 17/400 title, contextual icons, ⋮ menu, panel trigger) and a LEFT drawer; wide = persistent 248 px sidebar with the same `NavContent` (logo 32 + wordmark, small-caps muted section labels LEARN/COMMUNITY/ACCOUNT, courses with colour dots, dismissible tip, bell/settings/theme icon row, account email). Active row = soft grey pill.
- **Where actions go**: primary contextual action = one icon in the top bar (`right`); secondary/rare actions = the ⋮ `menu` of `ScreenScaffold`; filters/settings = the RIGHT panel (`panel` prop, or `SidePanel` for in-screen triggers). Wide screens dock the right panel beside the content. Bottom `Sheet`s remain only for pickers and short forms; confirmations use `Dialog`.
- **Primitives** (`components/ui`): `Drawer` (left/right, 250 ms slide, scrim, swipe/Escape/scrim close, web focus trap, safe areas, `dock`), `DrawerSection`, `SidePanel`, `Popover`/`Menu`/`MenuButton`/`SelectField` (anchored, flips above, soft shadow only here), `Switch` (40x24, 150 ms), `Dialog` + `Stepper`, `OptionCard`, `SectionToggleHeader`/`CollapsibleSection`, `ToggleRow`. Placement maths: `lib/popover.ts` (tested).

## 8. Home screens (v3.2)
- Both homes use `ScreenScaffold width="wide"` and `features/home/*`: `HomeLayout` (narrow = one column; wide = main column up to 700 px plus a 360 px right rail, hairline-separated, same top edge), `HomeHeader` (muted date line, one 28/300 greeting, one summary sentence from real counts; the top bar only says "Home"), `QuickActions` (36 px pills), `AttentionRow`/`CourseRow`/`ActivityRow` on `HomeRow` (16 px thin icon or 8 px dot, 14/500 title, 13 muted line, value, chevron, optional 2 px `ProgressLine`), `WeekStrip` (Mon to Sun with deadline dots, tap filters the list), `AllClear` (tiny line-art check instead of a stack of zero rows).
- Every block shares its column's left edge; only the hover rect bleeds 8 px. No fabricated numbers: counts come from `v_assignments`, `v_doubts`, `v_regrades`, `v_cases`, `v_courses`, `v_notifications`, `v_my_submissions`.
- Empty states never leave the page padding: `ListGroup` provides `BleedContext`; `EmptyState`, `ErrorState`, `SkeletonRows`, `Note` (and plain `Text` children) re-apply the screen padding through `useBleedInset()`.
