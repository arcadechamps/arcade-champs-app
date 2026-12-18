// Implements: FR-070. Design-system tokens (docs/design/arcade_champs_design_system.md, dark scheme, plan 11.2 and 11.5a).
// The first block keeps the old key names so the play, login and summary screens keep working.
import type { TextStyle } from 'react-native';

export const colors = {
  bg: '#12131E', // surface
  card: '#1E1F2A', // surface-container
  border: '#424754', // outline-variant
  text: '#E2E1F1', // on-surface
  muted: '#C2C6D6', // on-surface-variant
  accent: '#4D8EFF', // primary-container: primary actions
  good: '#10B981',
  bad: '#FFB4AB',
  warn: '#F59E0B',

  // Design tokens used by the menu screens.
  surfaceLowest: '#0C0D18',
  surfaceLow: '#1A1B26',
  surfaceHigh: '#282935',
  surfaceHighest: '#333440',
  primary: '#ADC6FF',
  onAccent: '#001C46', // label on the blue buttons
  magenta: '#AA0266', // secondary-container: badges
  onMagenta: '#FFBAD3',
  outline: '#8C909F',
} as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, full: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, section: 32, page: 16 } as const;

/** Font family names, as registered in the root layout with useFonts. */
export const fonts = {
  display: 'Alata_400Regular',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemi: 'InstrumentSans_600SemiBold',
  mono: 'SplineSansMono_500Medium',
  monoSemi: 'SplineSansMono_600SemiBold',
} as const;

/** Type scale from the design system. Weight comes from the font file, so no fontWeight is set. */
export const type = {
  displayMobile: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.25 },
  headlineLg: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.2 },
  headlineMd: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28 },
  titleLg: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 24, letterSpacing: -0.1 },
  titleMd: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22 },
  bodyMd: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodySm: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  labelLg: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, letterSpacing: 0.1 },
  labelMd: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  labelSm: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 14, letterSpacing: 0.2 },
  monoMd: { fontFamily: fonts.monoSemi, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  monoSm: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;
