import {DevSettings, I18nManager} from 'react-native'
import * as Updates from 'expo-updates'
import {useLingui} from '@lingui/react'

import {IS_E2E, IS_WEB} from '#/env'

const RTL_LANGUAGES = new Set([
  'ar',
  'arc',
  'ckb',
  'dv',
  'fa',
  'he',
  'ku',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi',
])

export function isRTLLanguage(language: string): boolean {
  return RTL_LANGUAGES.has(language.split('-')[0].toLowerCase())
}

export function useIsRTL(): boolean {
  const {i18n} = useLingui()
  return isRTLLanguage(i18n.locale || 'en')
}

/**
 * Mirrors the whole UI for right-to-left languages. Native layout direction is
 * applied by the platform on the next start, so we reload once when it changes.
 */
export function syncLayoutDirection(language: string): void {
  const rtl = isRTLLanguage(language)

  if (IS_WEB) {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr'
      document.documentElement.lang = language
    }
    return
  }

  I18nManager.allowRTL(true)
  if (I18nManager.isRTL === rtl) {
    return
  }

  I18nManager.forceRTL(rtl)
  if (IS_E2E) {
    return
  }
  // Let the current frame commit before restarting.
  setTimeout(() => {
    void (async () => {
      try {
        if (Updates.isEnabled) {
          await Updates.reloadAsync()
        } else {
          DevSettings.reload()
        }
      } catch {
        // Reload can be unavailable in development; the direction still applies
        // on the next cold start.
      }
    })()
  }, 0)
}
