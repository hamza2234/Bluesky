import AsyncStorage from '@react-native-async-storage/async-storage'
import {useEffect} from 'react'
import {Platform} from 'react-native'
import {useQuery} from '@tanstack/react-query'

import {useSession} from '#/state/session'

import {registerInstall, verifySession} from './api'

const INSTALL_KEY = 'story_install_id'

/**
 * حالة اشتراك الحساب الحالي، مشتركة بين شريط التطبيق الأعلى وشاشة فون إكس
 * عبر كاش React Query نفسه.
 */
export function usePhoneXSession() {
  const {currentAccount, hasSession} = useSession()
  const did = currentAccount?.did ?? ''
  const accessJwt = currentAccount?.accessJwt ?? ''

  const query = useQuery({
    queryKey: ['phonex-session', did],
    queryFn: () => verifySession(did, accessJwt),
    enabled: hasSession && !!did && !!accessJwt,
    staleTime: 60_000,
  })

  return {
    did,
    accessJwt,
    handle: query.data?.handle ?? currentAccount?.handle ?? '',
    hasSession,
    subscription: query.data?.subscription ?? null,
    isOwner: !!query.data?.is_owner,
    loading: query.isLoading,
    error: query.error ? (query.error as Error).message : null,
    refresh: query.refetch,
  }
}

export function usePhoneX() {
  const session = usePhoneXSession()
  const {did} = session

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

  return session
}
