export const colors = {
  bg: '#000000',
  header: '#000000',
  surface: '#1d1f35',
  panel: '#1e2033',
  slate: '#272945',
  coral: '#fb4a5e',
  coralDeep: '#df475a',
  coralSoft: '#ff6d7d',
  coralBorder: '#ff9aa5',
  maroon: '#4a3441',
  greenDeep: '#1c6747',
  green: '#55ee9c',
  /** A fog tile one right answer in: halfway to cleared green. */
  greenHalf: '#2e8f5f',
  /** A fog tile not yet answered. */
  fogTile: '#2c2d45',
  red: '#f95362',
  track: '#3e3d5b',
  cream: '#fbf8c6',
  combo: '#ffc93c',
  koi: '#e7834a',
  night: '#0d0f22',
  text: '#ffffff',
  muted: '#9a9cb8',
  /** Secondary text: artists, counts, times, inactive filters. */
  dim: '#7d7f9c',
  /** Hairline dividers between bars and sections. */
  line: '#23243a',
  lavender: '#b4a6e6',
  scrim: '#090a1699',
} as const;

/**
 * Two pixel typefaces, so nothing reads as a default font. `body` (DotGothic16) covers English and Japanese: every
 * title, artist, lyric and line of copy. `pixel` (Jersey 15) is for headings, tabs, numbers and button labels, in
 * sentence case; it has no Japanese. Each has one weight, so every weight maps to Regular and hierarchy comes from
 * size and color. `Label` maps `fontWeight` onto these; other text should spread `font(...)` into its style.
 */
export const fonts = {
  body: { regular: 'DotGothic16-Regular', medium: 'DotGothic16-Regular', bold: 'DotGothic16-Regular' },
  pixel: { regular: 'Jersey15-Regular', medium: 'Jersey15-Regular', bold: 'Jersey15-Regular' },
} as const;

export type FontRole = keyof typeof fonts;

/** The same two families by their CSS names (Fontsource), where weights come from `font-weight` instead of face names. */
export const fontFamilies = { body: 'DotGothic16', pixel: 'Jersey 15' } as const satisfies Record<FontRole, string>;
