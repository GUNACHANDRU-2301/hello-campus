# HELLO CAMPUS — Design System Documentation

> **Tagline:** "Your Campus. Your World."  
> **Phase:** Phase B (Brand Assets, Design Tokens, Full Component Library, Dev DesignSystem Screen) — Screens and navigation shell will expand this document in Phases C–D.

---

## 1. Brand Identity & Logo Usage Rules

### Source & Extraction Policy
- **Authorized sources only:** Top large lime `H` mark (`208×304` crop) and middle black horizontal lockup (`544×100` crop) from the official brand sheet. Small bottom lockups and the gradient `.webp` were excluded.
- **Vector fidelity:** Both shapes were vector-traced from 4× bicubic upscaled clean masks using Potrace cubic Beziers without redrawing, rotating, stretching, or re-typesetting. Tone variants (`lime` `#B8F500`, `black` `#171717`, `white` `#FFFFFF`) are flat-recolored from the exact same vector paths.
- **Asset inventory (`/mobile/assets/brand/`):**
  - `logo-mark-lime.{png,svg}`, `logo-mark-black.{png,svg}`, `logo-mark-white.{png,svg}`
  - `logo-full-black.{png,svg}`, `logo-full-white.{png,svg}`, `logo-full-lime.{png,svg}`
  - `app-icon.{png,svg}` (`#B8F500` rounded square + `#171717` mark)
- **Expo / Android generated assets (`/mobile/assets/`):**
  - `icon.png` (`1024×1024`, `#B8F500` square + `#171717` mark)
  - `android-icon-foreground.png` (`1024×1024` transparent, `#171717` mark inside 66% adaptive safe zone)
  - `android-icon-background.png` (`1024×1024` solid `#B8F500`)
  - `android-icon-monochrome.png` & `notification-icon.png` (pure `#FFFFFF` monochrome mark)
  - `splash-icon.png` (`#171717` on `#F8F8F5` light splash) & `splash-icon-dark.png` (`#B8F500` on `#171717` dark splash)

### `<Logo />` Component Contract
All logo rendering must go through `<Logo variant="mark | full" tone="lime | black | white" size surfaceTone enforceClearSpace />` (`mobile/src/components/Logo/Logo.tsx`):
- **Aspect ratio:** Width is derived strictly from the vector `viewBox` (`822:1223` for `mark`, `2179:413` for `full`).
- **Clear space:** `enforceClearSpace` (default `true`) enforces padding `>=` mark stem width on all four sides (`stemRatio = 283/1223` for `mark`, `101/413` for `full`).
- **Surface rules:**
  - Light / off-white surfaces (`#F8F8F5`, `#FFFFFF`): **`black` only**. Never place `lime` or `white` on light surfaces.
  - Dark surfaces (`#121211`, `#171717`): **`white` or `lime`**. Never place `black` on dark surfaces.

---

## 2. Color Tokens (`/mobile/src/theme/colors.ts`)

### Official Brand Colors
- `brand.lime`: `#B8F500` (accent only — primary CTAs, active tab indicator, progress, key dark-mode highlights; never flood screens)
- `brand.black`: `#171717` (always used for text/icons placed on `#B8F500`)
- `brand.offWhite`: `#F8F8F5`
- `brand.white`: `#FFFFFF`

### Lime Scale (`50`–`900`)
`50: #F4FCE0`, `100: #E7F9B8`, `200: #D4F778`, `300: #C5F63B`, `400: #B8F500` (`brand.lime`), `500: #9FD400`, `600: #7CA600`, `700: #496600` (WCAG AA light-surface accent text), `800: #354B00`, `900: #223100`.

### Theme Surfaces & Text
| Token | Light Theme | Dark Theme |
|---|---|---|
| `background` | `#F8F8F5` | `#121211` |
| `surface` | `#FFFFFF` | `#1A1A18` |
| `surfaceElevated` | `#FFFFFF` | `#242421` |
| `surfaceMuted` | `#EFEFE9` | `#20201D` |
| `border` | `#DDDCD4` | `#2E2E29` |
| `borderStrong` | `#C5C4BA` | `#45453E` |
| `textPrimary` | `#171717` | `#F8F8F5` |
| `textSecondary` | `#5E5E5A` | `#A8A8A2` |
| `textDisabled` | `#8F8F89` | `#6E6E68` |
| `accentText` | `#496600` | `#B8F500` |
| `onAccent` | `#171717` | `#171717` |

### Semantic & Attendance States (Non-Color Cues Required)
- `present` (`success`): `CheckCircle2` + `"Present"` (`P`)
- `absent` (`danger`): `XCircle` + `"Absent"` (`A`)
- `late` (`warning`): `Clock3` + `"Late"` (`L`)
- `onDuty` (`info`): `Briefcase` + `"On Duty"` (`OD`)

### Verified WCAG 2.1 AA Contrast Matrix (`auditThemeContrast()`)
Every pair passes `>= 4.5:1`:

| Theme | Pair | Foreground | Background | Ratio |
|---|---|---|---|---|
| Light | `textPrimary / background` | `#171717` | `#F8F8F5` | **16.85:1** |
| Light | `textPrimary / surface` | `#171717` | `#FFFFFF` | **17.93:1** |
| Light | `textPrimary / surfaceMuted` | `#171717` | `#EFEFE9` | **15.53:1** |
| Light | `textSecondary / background` | `#5E5E5A` | `#F8F8F5` | **6.12:1** |
| Light | `textSecondary / surface` | `#5E5E5A` | `#FFFFFF` | **6.51:1** |
| Light | `textSecondary / surfaceMuted` | `#5E5E5A` | `#EFEFE9` | **5.64:1** |
| Light | `onAccent / accent (lime)` | `#171717` | `#B8F500` | **13.74:1** |
| Light | `accentText / background` | `#496600` | `#F8F8F5` | **6.20:1** |
| Light | `accentText / surface` | `#496600` | `#FFFFFF` | **6.60:1** |
| Light | `success fg / bg` | `#135D33` | `#E6F6EC` | **7.10:1** |
| Light | `warning fg / bg` | `#7A4900` | `#FEF3D6` | **6.84:1** |
| Light | `danger fg / bg` | `#991B1B` | `#FDE8E8` | **7.08:1** |
| Light | `info fg / bg` | `#154B8A` | `#E7F1FC` | **7.64:1** |
| Dark | `textPrimary / background` | `#F8F8F5` | `#121211` | **17.62:1** |
| Dark | `textPrimary / surface` | `#F8F8F5` | `#1A1A18` | **16.38:1** |
| Dark | `textPrimary / surfaceMuted` | `#F8F8F5` | `#20201D` | **15.35:1** |
| Dark | `textSecondary / background` | `#A8A8A2` | `#121211` | **7.84:1** |
| Dark | `textSecondary / surface` | `#A8A8A2` | `#1A1A18` | **7.29:1** |
| Dark | `textSecondary / surfaceMuted` | `#A8A8A2` | `#20201D` | **6.83:1** |
| Dark | `onAccent / accent (lime)` | `#171717` | `#B8F500` | **13.74:1** |
| Dark | `accentText / background` | `#B8F500` | `#121211` | **14.37:1** |
| Dark | `accentText / surface` | `#B8F500` | `#1A1A18` | **13.36:1** |
| Dark | `success fg / bg` | `#6EE79E` | `#132D1E` | **9.56:1** |
| Dark | `warning fg / bg` | `#FCD34D` | `#32240B` | **10.46:1** |
| Dark | `danger fg / bg` | `#FCA5A5` | `#341618` | **8.69:1** |
| Dark | `info fg / bg` | `#93C5FD` | `#152538` | **8.60:1** |

---

## 3. Typography (`/mobile/src/theme/typography.ts`)

- **Selected family:** **Plus Jakarta Sans** (`@expo-google-fonts/plus-jakarta-sans`), held behind `expo-splash-screen` until loaded.
- **Justification:** Plus Jakarta Sans pairs geometric, open-counter lowercase letterforms matching the friendly `hello campus` wordmark with crisp legibility at dense 11–14 px mobile UI sizes.
- **Type Scale:**
  - `display`: `32 / 38`, Bold (`700`), `-0.6`
  - `h1`: `26 / 32`, Bold (`700`), `-0.4`
  - `h2`: `22 / 28`, SemiBold (`600`), `-0.25`
  - `h3`: `18 / 24`, SemiBold (`600`), `-0.15`
  - `title`: `16 / 22`, SemiBold (`600`), `0`
  - `body`: `15 / 22`, Regular (`400`), `0`
  - `bodySmall`: `13 / 18`, Regular (`400`), `0.05`
  - `label`: `13 / 16`, SemiBold (`600`), `0.1`
  - `caption`: `11 / 15`, Medium (`500`), `0.2`

---

## 4. Spacing, Shape, Elevation & Motion (`/mobile/src/theme/spacing.ts`, `motion.ts`)

- **4pt Spacing Grid:** `4, 8, 12, 16, 20, 24, 32, 40, 48` (`xxs`–`huge`).
- **Radii:** `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`, `pill: 999`.
- **Elevation:** Soft low-opacity shadows in light mode (`sm`, `md`, `lg`); 1px border + surface elevation steps in dark mode.
- **Motion:** `fast: 120ms`, `normal: 200ms`, `slow: 320ms`; `pressScale: 0.98`.
- **Touch Targets:** Minimum `48dp` interactive hit area (`MIN_TOUCH_TARGET_DP`).

---

## 5. Theme Engine & Campus Rules Config

- **Theme Engine (`/mobile/src/theme/ThemeContext.tsx`):** Persists `light | dark | system` mode in `AsyncStorage`, syncs status/navigation bar styling, and exposes `useTheme()`.
- **Campus Rules (`/mobile/src/config/campusRules.ts`):** Single source of truth for academic/campus configuration (`dayOrderCycleLength`, dynamic `getDayOrderLabels(cycleLength)` supporting 5-day or 6-day schedules, temporary `periodsPerDay` / `periodLengthMinutes` / `periodTimes` / empty-safe `breakAfterPeriods` currently seeded from I MCA Even 2025 pending college-wide confirmation, `lowAttendanceThresholdPercent: 75`, `attendanceEditWindowHours: 24`, and `adminMobilePolicy: 'web_portal_only'`). No second academic config exists anywhere in the repo.

---

## 6. Component Library (`/mobile/src/components`)

All components consume `useTheme()` exclusively (zero hardcoded colors/sizes), enforce `48dp` minimum interactive hit targets, support system font scaling (`maxFontSizeMultiplier`), respect `useReducedMotion()`, and run cleanly in **Expo Go** (no custom native modules).

| Category | Components |
|---|---|
| **Primitives** (`/primitives`) | `Text`, `Box`, `Stack` (`HStack`, `VStack`), `Spacer`, `Divider`, `Icon` (`lucide-react-native` registry), `Logo`, `Avatar` (initials fallback), `Badge`, `Chip`, `Tag` |
| **Inputs** (`/inputs`) | `Button` (`primary | secondary | ghost | danger`, `sm | md | lg`, `loading`, `disabled`), `IconButton`, `TextInput` (label, helper, error, password toggle), `SearchBar`, `Select` (bottom-sheet picker), `DatePicker` (pure RN Expo Go sheet calendar), `Checkbox`, `Radio` & `RadioGroup`, `Switch`, `SegmentedControl`, `FilePicker` |
| **Surfaces** (`/surfaces`) | `Card` (`elevated | outlined | muted | darkAccent`), `ListItem`, `SectionHeader`, `Banner`, `BottomSheet`, `Modal`, `Toast` (`ToastProvider`, `useToast`), `ActionSheet` |
| **Feedback** (`/feedback`) | `Skeleton` (`SkeletonCard`, `SkeletonList`), `EmptyState`, `ErrorState`, `OfflineBanner`, `RefreshControl` |
| **Domain** (`/domain`) | `DayOrderPill` (dynamic `CAMPUS_RULES.dayOrderCycleLength`), `TimetableSlot`, `AttendanceRing` (Reanimated SVG + `CAMPUS_RULES.lowAttendanceThresholdPercent` warning), `AttendanceStatusToggle` (`Present/Absent/Late/On Duty` icon+label cues), `AssignmentCard`, `MaterialItem`, `AnnouncementCard`, `StatTile`, `NotificationItem` |
| **Dev Showcase** | `__DEV__`-only `DesignSystemScreen` (`/mobile/src/screens/dev/DesignSystemScreen.tsx`) with live Light / Dark / System toggle |

---

## 7. Known Mocks (Jest Test Environment)

The following native/runtime modules are mocked in `mobile/jest.setup.ts` for Node-based Jest/RNTL execution. Their real animation, haptic, and persistence behaviors are verified on physical Android hardware via **Expo Go**:

- `react-native-reanimated`: Mocked with synchronous style/prop evaluation and shared-value `.get()` / `.set()` stubs (no native Worklets runtime in Jest).
- `expo-haptics`: Mocked as resolved no-op promises (`impactAsync`, `selectionAsync`, `notificationAsync`).
- `expo-navigation-bar`: Mocked (`NavigationBar.setStyle`, `setHidden`) as no-op spies.
- `@react-native-async-storage/async-storage`: Mocked with an in-memory `Map` for deterministic theme persistence tests.
