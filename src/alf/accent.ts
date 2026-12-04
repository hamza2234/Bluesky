import {
  createThemes,
  DEFAULT_PALETTE,
  DEFAULT_SUBDUED_PALETTE,
} from '@bsky.app/alf'

import {darken, lighten} from '#/alf/util/colorGeneration'
import {device, type Device} from '#/storage'

export type AccentColor = Device['accentColor']

export const ACCENT_COLORS: Record<AccentColor, string> = {
  purple: '#7C3AED',
  blue: '#006AFF',
  green: '#059669',
  orange: '#EA580C',
  red: '#DC2626',
  pink: '#DB2777',
}

export const DEFAULT_ACCENT: AccentColor = 'purple'

export function getAccentColor(): AccentColor {
  return device.get(['accentColor']) ?? DEFAULT_ACCENT
}

export function setAccentColor(accent: AccentColor) {
  device.set(['accentColor'], accent)
}

export function subscribeAccentColor(listener: () => void) {
  const sub = device.addOnValueChangedListener(['accentColor'], listener)
  return () => sub.remove()
}

function primaryShades(base: string) {
  return {
    primary_25: lighten(base, 44),
    primary_50: lighten(base, 40),
    primary_100: lighten(base, 34),
    primary_200: lighten(base, 26),
    primary_300: lighten(base, 17),
    primary_400: lighten(base, 8),
    primary_500: base,
    primary_600: darken(base, 6),
    primary_700: darken(base, 12),
    primary_800: darken(base, 18),
    primary_900: darken(base, 24),
    primary_950: darken(base, 29),
    primary_975: darken(base, 34),
  }
}

export function buildAccentThemes(accent: AccentColor) {
  if (accent === 'blue') return undefined

  const shades = primaryShades(ACCENT_COLORS[accent])
  return createThemes({
    defaultPalette: {...DEFAULT_PALETTE, ...shades},
    subduedPalette: {...DEFAULT_SUBDUED_PALETTE, ...shades},
  })
}
