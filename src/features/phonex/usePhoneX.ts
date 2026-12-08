import AsyncStorage from '@react-native-async-storage/async-storage'
import {useCallback, useEffect, useState} from 'react'
import {Platform} from 'react-native'

import {useSession} from '#/state/session'

import {registerInstall, verifySession, type Subscription} from './api'

const INSTALL_KEY = 'story_install_id'

/**
 * حالة Story: هوية الحساب (من جلسة AT Protocol) + اشتراكه + كونه مالكاً.
 * تُستدعى مرة واحدة في حاوية الشاشات.
 */
export function usePhoneX() {
  const {currentAccount, hasSession} = useSession()
  const did = currentAccount?.did ?? ''
  const accessJwt = currentAccount?.accessJwt ?? ''

  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [isOwner, setIsOwner] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!hasSession || !did || !accessJwt) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const info = await verifySession(did, accessJwt)
      setSubscription(info.subscription)
      setIsOwner(!!info.is_owner)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'تعذّر الاتصال بالخادم')
    } finally {
      setLoading(false)
    }
  }, [did, accessJwt, hasSession])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let id = await AsyncStorage.getItem(INSTALL_KEY)
        if (!id) {
          id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
          await AsyncStorage.setItem(INSTALL_KEY, id)
        }
        if (alive) await registerInstall(id, Platform.OS, did || undefined)
      } catch {
        // عدّاد الإحصائيات لا يجب أن يعطّل التطبيق.
      }
    })()
    return () => {
      alive = false
    }
  }, [did])

  return {did, accessJwt, hasSession, subscription, isOwner, loading, error, refresh}
}
