import {useEffect, useState} from 'react'
import {Linking} from 'react-native'

import {LEGAL_TERMS_URL} from './legal'
import {getPublicSettings} from './api'

let cached: string | null = null

export async function getSupportUrl(): Promise<string> {
  if (cached !== null) return cached
  try {
    const {supportUrl} = await getPublicSettings()
    cached = supportUrl
  } catch {
    cached = ''
  }
  return cached
}

export async function openSupport() {
  const url = await getSupportUrl()
  await Linking.openURL(url || LEGAL_TERMS_URL).catch(() => {})
}

export function useSupportUrl(defaultUrl = LEGAL_TERMS_URL) {
  const [url, setUrl] = useState(defaultUrl)
  useEffect(() => {
    let alive = true
    void getSupportUrl().then(u => {
      if (alive && u) setUrl(u)
    })
    return () => {
      alive = false
    }
  }, [])
  return url
}
