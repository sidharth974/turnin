# Turnin design system v2 (supersedes v1)

Goal: the calm, full-screen, flat feel of Opinion Threads, with Google Classroom's friendly colour. No UI kit: our own primitives on **lucide** icons and **Reanimated**, all values from `theme/tokens.ts`.

## 1. Rules (apply to every screen)
1. **Flat, not cards.** The page itself is the surface. No card inside a card, no bordered boxes around sections. Content sits on the page background; separate things with whitespace, a section heading and hairline dividers. Allowed containers: (a) a list group = full-bleed rows with an inset 1 px divider, (b) one "feature surface" per screen at most (e.g. the sticky submit bar, a colour banner), (c) sheets/dialogs.
2. **Edge to edge.** Lists and banners run to the screen edge on narrow screens. On wide screens the content area fills the space beside the sidebar up to ~1200 px (not a 720 px strip) and uses **two panes** where it fits (list | detail, instructions | work area).
3. **One accent per row.** A row has a leading mark (course colour dot/avatar/icon), a title, one secondary line, and one trailing item (status pill or value or chevron). Never more.
4. **Big plain headers.** Screen title 28/700 Inter, left aligned, with the primary action as a single icon or pill on the right. Section titles 17/700 (no uppercase letter-spaced captions except tiny 12/600 muted labels inside forms).
5. **Secondary options live in bottom sheets** (filters, sort, more actions), never inline clutter. Rare actions are icon-only.
6. **No duplicated information** on a screen (e.g. the due time appears once).
7. **Motion is feedback**: spring press, staggered entry, no decoration; respect reduced motion.
8. **Every state designed**: loading skeleton rows, empty state with an icon and one action, error with retry.
9. Touch targets 44 px, text contrast >= 4.5:1, status never by colour alone (icon + label).

## 2. Typography
**Inter only** (400, 500, 600, 700), exactly as Opinion Threads. No serif anywhere in the app. Scale: 12 caption, 13 meta, 15 body, 17 row title / section title, 20 sheet title, 28 screen title (700). Numbers (marks, %) 700. Monospace only inside the code editor.

## 3. Colour (Classroom-friendly, vivid but clean)
Light: bg `#FFFFFF`, surface `#FFFFFF`, surface2 `#F1F3F4`, border `#DADCE0`, text `#202124`, text2 `#3C4043`, muted `#5F6368`, accent `#1A73E8`, onAccent `#FFFFFF`, accentInk `#1967D2`, danger `#D93025`, ok `#188038`, warn `#E37400`, scrim rgba(32,33,36,.4).
Dark (as Opinion Threads' base): bg `#0B0C10`, surface `#13151C`, surface2 `#191C26`, border `#242735`, text `#F2F3F7`, text2 `#D6D8E2`, muted `#9AA0B4`, accent `#8AB4F8`, onAccent `#0B0C10`, accentInk `#8AB4F8`, danger `#F28B82`, ok `#81C995`, warn `#FDD663`.
**Course colours** (assigned per course, used for dots, avatars, banners, progress rings; each has `solid`, `soft` tint and readable `ink`): blue `#1A73E8`, green `#188038`, red `#D93025`, amber `#F9AB00`, purple `#9334E6`, teal `#12B5CB`, orange `#E8710A`, pink `#E52592`.
**Status** (always icon + label): draft slate, submitted blue, late orange, graded green, missing red, returned amber, excused purple.
Accent themes (Slack-style, user selectable): Blue (default), Green, Purple, Teal, Orange, Pink, Mono.
Colour is the hero on the Classroom-style **course banner** (full-width band in the course colour with the course title in white) and on course dots/avatars; everything else stays neutral so those pop.

## 4. Shape and space
Radius: pill 999 for chips/buttons/status, 12 for fields, 16 for sheets and the single feature surface. Row height 56-72. Screen side padding 16 narrow / 24 wide. Section gap 24. No shadows except sheets/menus.

## 5. Layout patterns
- **Wide (>= 900 px)**: left sidebar (icons + labels, course list with colour dots, profile at the bottom), content area full width. Master/detail where it fits.
- **Narrow**: bottom tab bar, full-bleed lists, sticky bottom action bar for the primary action (Submit, Save).
- **Course page**: colour banner (title, code, term) then tabs (Stream, Assignments, People/Roster, Doubts, Grades) as plain underlined text tabs.
- **Assignment page (student)**: wide = left pane instructions + meta, right pane the work area (editor/answer/quiz); narrow = meta line, instructions, work area, sticky submit bar. The code editor gets the width (>= 60% on wide); console/tests sit under it or in a right panel, never squeezing the editor below 480 px.
- **Lists** (assignments, submissions, doubts, notifications, members): one row component, 1 px inset divider, tap target = whole row.
- Forms: label above field, 12 px radius, filled `surface2` fields without borders, error text below.

## 6. Primitives (components/ui)
Keep the existing export names and props (screens depend on them) but re-skin: `Card` becomes a flat container (no border, no fill by default; `variant="feature"` is the only filled one), `Row`/`ListGroup` carry dividers, `Section` is heading + content, `Chip`/`StatusPill` are pills, `Button` variants primary/secondary/ghost/danger as pills, `Sheet`/`Dialog`/`Toast` unchanged in behaviour. Add `CourseBanner`, `CourseDot`, `ListGroup`, `Tabs` (underlined text tabs), `SectionHeader`, `ScreenHeader`.
