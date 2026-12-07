import {useCallback, useEffect, useState} from 'react'

import {useSession} from '#/state/session'

import {verifySession, type Subscription} from './api'

/**
 * حالة Story الخاصة: هوية الحساب (من جلسة AT Protocol) + اشتراكه.
 * تُستدعى مرة واحدة في حاوية الشاشات، لا في كل شاشة، تجنّبًا لتكرار التحقق.
 */
export function usePhoneX() {
  const {currentAccount, hasSession} = useSession()
  const did = currentAccount?.did ?? ''
  const accessJwt = currentAccount?.accessJwt ?? ''

  const [subscription, setSubscription] = useState<Subscription | null>(null)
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
    } catch (e: any) {
      setError(e?.message || 'تعذّر الاتصال بالخادم')
    } finally {
      setLoading(false)
    }
  }, [did, accessJwt, hasSession])

  useEffect(() => {
    refresh()
  }, [refresh])

  return {did, accessJwt, hasSession, subscription, loading, error, refresh}
}
