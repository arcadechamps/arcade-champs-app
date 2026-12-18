---
name: "Arcade Champs iOS"
description: "Clean modern iOS design system for Arcade Champs, pairing deep midnight surfaces and electric arcade accents with crisp HIG-inspired layout and typography."
---

## Overview

Arcade Champs brings skill-based retro arcade competitions to a clean, modern iOS-native mobile experience. Inspired by Apple Human Interface Guidelines and classic arcade cabinets, the interface pairs deep midnight-indigo surfaces with electric arcade blue and vibrant magenta accents, keeping every screen focused, scannable, and tactile.

The aesthetic is **Dark Mode Modern iOS**: structured tonal layering, generous breathing room, crisp 1px hairline borders, and high-contrast typography. It avoids cluttered neon glow blobs, heavy drop shadows, and dense walls of text, letting game artwork, contest prizes, and live rankings take center stage.

## Colors

The palette preserves Arcade Champs' signature midnight-indigo canvas, electric blue primary actions, and magenta competition accents, tuned for WCAG AA contrast across all surfaces.

- **Primary:** Electric Arcade Blue for primary CTAs, active tabs, and key navigation highlights.
- **Secondary:** Arcade Magenta for paid contest highlights, prize callouts, and competitive badges.
- **Tertiary:** Trophy Amber/Gold for leaderboard podiums, winner banners, and rank #1 accents.
- **Success:** Emerald Green for Anti-Cheat verification and live status indicators.

```yaml
colors:
  success: "#10B981"
  on-success: "#00291B"
  gold: "#F59E0B"
  on-gold: "#1F1200"
  light:
    primary: "#0058BE"
    on-primary: "#FFFFFF"
    primary-container: "#2170E4"
    on-primary-container: "#FEFCFF"
    secondary: "#B4136D"
    on-secondary: "#FFFFFF"
    secondary-container: "#FD56A7"
    on-secondary-container: "#600037"
    tertiary: "#924700"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#B75B00"
    on-tertiary-container: "#FFFBFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FBF8FF"
    on-background: "#1A1B26"
    surface: "#FBF8FF"
    surface-dim: "#DAD8E9"
    surface-bright: "#FBF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F2FF"
    surface-container: "#EEECFD"
    surface-container-high: "#E8E6F7"
    surface-container-highest: "#E2E1F1"
    on-surface: "#1A1B26"
    surface-variant: "#DEE2F2"
    on-surface-variant: "#424754"
    outline: "#727785"
    outline-variant: "#C2C6D6"
  dark:
    primary: "#ADC6FF"
    on-primary: "#002E6A"
    primary-container: "#4D8EFF"
    on-primary-container: "#001C46"
    secondary: "#FFB0CD"
    on-secondary: "#640039"
    secondary-container: "#AA0266"
    on-secondary-container: "#FFBAD3"
    tertiary: "#FFB786"
    on-tertiary: "#502400"
    tertiary-container: "#DF7412"
    on-tertiary-container: "#351600"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#12131E"
    on-background: "#E2E1F1"
    surface: "#12131E"
    surface-dim: "#12131E"
    surface-bright: "#383845"
    surface-container-lowest: "#0C0D18"
    surface-container-low: "#1A1B26"
    surface-container: "#1E1F2A"
    surface-container-high: "#282935"
    surface-container-highest: "#333440"
    on-surface: "#E2E1F1"
    surface-variant: "#424754"
    on-surface-variant: "#C2C6D6"
    outline: "#8C909F"
    outline-variant: "#424754"
```

## Typography

A three-role typographic hierarchy pairs **Alata** for crisp, geometric display headlines with **Instrument Sans** for ultra-legible iOS-style interface copy, and **Spline Sans Mono** for tabular scores, countdown timers, and rank numbers.

```yaml
typography:
  display-lg:
    fontFamily: "Alata"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Alata"
    fontSize: 30px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Alata"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The mobile layout uses a 390px iOS-first fluid grid with 16px horizontal page margins, 12px–16px vertical card gaps, and 24px section spacing. All spacing steps sit on a strict 4px/8px grid, with generous bottom padding (`96px`) on scrolling destinations to clear the fixed iOS tab bar and home indicator.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy is established through **tonal surface layering** (`surface` → `surface-container-low` → `surface-container` → `surface-container-high`) paired with subtle 1px `outline-variant` hairline borders. Sticky iOS headers and the bottom tab bar use frosted translucent dark surfaces (`surface-container-lowest/90` with `backdrop-blur-md`) and a 1px top/bottom separator.

## Shapes

All interactive elements, cards, and chips use iOS-inspired continuous rounded corners. Primary buttons and segmented controls use `rounded-md` (14px) or `rounded-full` pills, while game and contest cards use `rounded-lg` (20px) with nested media thumbnails stepped down to `rounded-md` (12px).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel immediate and tactile like native iOS controls. Taps and state transitions resolve in 120ms, while modal sheets and tab switches ease out over 220ms. Respect `prefers-reduced-motion` and animate only `transform` and `opacity`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Energetic, direct, and fair-play focused. Short, punchy arcade phrasing without marketing fluff.
- **Capitalisation:** Title Case for screen titles, game titles, and primary button labels (`Enter Contest`, `Free Play`, `View Rankings`); sentence case for descriptions and empty states.
- **Numbers & Timers:** Always use tabular monospace figures for scores (`6,700 pts`), countdowns (`9d 8h`), and prize amounts (`$250`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
