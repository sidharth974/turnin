# Design system (principles from Opinion Threads, re-skinned for Turnin)

Same architecture of tokens, primitives and motion. The *look* should be its own: pick a Turnin accent (suggest a calm blue or green; the lime `#D1FE17` is Opinion Threads' identity). Everything below is a tokens-first system: change the tokens, not the screens.

## 1. Principles
1. **Tokens only.** No hard-coded colours, sizes or fonts in screens. Everything comes from `theme/tokens.ts`.
2. **Declutter.** One accent element per row. Secondary filters live in a bottom sheet. Rare actions are icon-only. Show active filters only when set.
3. **Content first, edge to edge.** Lists run full-width with thin gaps; cards are flat surfaces, not boxed with borders.
4. **Light by default**, dark supported, switchable (System / Light / Dark), plus accent themes.
5. **Motion is feedback, never decoration.** Short, springy, native-driver, respects reduced motion.
6. **Accessible by default.** 44 px touch targets, contrast >= 4.5:1 for text, never colour-only meaning.

## 2. Colour tokens (`Palette`)
`bg, surface, surface2, border, text, text2, muted, accent, onAccent, accentInk, danger, ok, stance[6], scrim`

| Token | Dark | Light |
|---|---|---|
| bg | #0b0c10 | #F6F7FA |
| surface | #13151C | #FFFFFF |
| surface2 | #191C26 | #EEF0F5 |
| border | #242735 | #E1E4EC |
| text | #F2F3F7 | #12141A |
| text2 | #d6d8e2 | #2A2E3B |
| muted | #8A8FA3 | #5F6578 |
| danger | #FF5C6C | #D6293D |
| ok | #3DDC97 | #14935E |
| scrim | rgba(0,0,0,.6) | rgba(20,24,40,.4) |

- `accent` fills buttons/chips; `onAccent` is the text on it; `accentInk` is the accent used **as text/icon on a surface** (darker in light mode so it stays readable).
- `stance[]` = six categorical colours. Turnin use: submission/grade status colours (submitted, late, graded, missing, returned, excused). Keep the order stable.
- `withAlpha(hex, a)` for tints (selected rows, badges). Helper `withAccent(base, mode, id)` swaps the accent without touching the rest.
- **Accent themes** (Slack-style): Neon, Ocean `#4CC9F0`, Sunset `#FF9F6B`, Grape `#B58CFF`, Mint `#3DDC97`, Rose `#FF7AC6`, Mono. Stored per user (`accent_theme`), mode stored as `theme_pref`.

## 3. Type
Inter via `@expo-google-fonts/inter`: Regular 400, Medium 500, SemiBold 600, Bold 700 (`fonts.*`). One `Text` component with size/weight props. Suggested scale: 12 caption, 13 meta, 15 body, 17 row title, 20 section title, 28 screen title. Numbers (marks, percentages) bold.

## 4. Shape and spacing
- Radius: card 20, field 14, thumb 12, media 14, bar 12, pill 999.
- Space: xs 4, sm 8, md 12, lg 16, xl 24. Screen side padding 14 (edge-to-edge cards cancel it with `bleed`).
- Bottom sheet: grabber 36x4, corner radius 14+, spring slide-up, dims with `scrim`.

## 5. Primitives (`components/ui`)
`Text`, `Button` (primary / secondary / ghost / danger, compact), `Chip` (selected = accent bg), `Card` (+ `bleed`), `Avatar`, `Switch` (haptic), `Sheet`, `Dialog`, `Toast`, `TabBar` (animated sliding indicator), `layout` (screen, body, app bar). Rows: leading icon/avatar, title, secondary line, trailing chevron/value.

## 6. Motion kit (`components/ui/motion.tsx`)
Based on animation principles (anticipation, squash, follow-through, ease in/out, staging):
- `APressable` + `useSquish(depth=.94)`: 80 ms press-in, spring release (friction 3.5, tension 260).
- `useBump(trigger)`: squash-and-stretch on success (e.g. submission accepted, mark saved).
- `FadeRise({index})`: 480 ms fade+rise, 70 ms stagger up to 6 items, curve `bezier(.2,.8,.2,1)`.
- Progress/bars fill with animation; tab indicator slides; sheets spring.
- Always `useNativeDriver: true`; haptics (`selectionAsync`) on toggles and confirmations only.

## 7. Patterns to carry over
- **Feed list** = edge-to-edge cards, 8 px gaps, search + one segmented sort control, filters in a "Topics"-style sheet (for Turnin: Course / Status sheet).
- **Detail screen** = app bar with back + 1-2 icon actions, content, sticky bottom action (Submit).
- **Bottom sheets** for secondary flows (filters, pickers, confirmations).
- **Profile** = header + one summary card + grouped list rows; each setting opens a sheet.
- **Empty / error / loading** states designed per screen, never blank.
- **Guided tour**: 4 short coachmarks anchored to real elements, shown once, replay from Profile.
- **Toasts** for success, **Dialog** only for destructive confirms.
- **Avatar picker** in a sheet; initials fallback.

## 8. Turnin screen ideas using these pieces
Login -> role-aware home. Student: "Due soon" list (status chips from `stance`), assignment detail (instructions, files, deadline countdown, Submit sheet with attachments + progress, grade/feedback after). Instructor: courses, create assignment (composer like the prompt composer, schedule/publish later), submissions list with filters sheet, grading screen with inline feedback. Notifications bell, reminders, profile + theme.

## 9. Files to copy/adapt first
`theme/tokens.ts`, `theme/theme-provider.tsx`, `components/ui/*`, `lib/avatar*.ts` (static only), `components/streak.tsx` is NOT needed. Keep the same folder layout: `src/{app,components,features,lib,lib/api,providers,theme,types}`.
