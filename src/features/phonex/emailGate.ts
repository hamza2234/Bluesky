import {useSyncExternalStore} from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

const KEY = 'phonex.emailVerifyPending'

let pending = false
// قيمة حُدِّثت بعد الإقلاع لا يجوز أن يطمسها ما هو مخزَّن قبله.
let touched = false
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

/** يُستدعى بعد إنشاء الحساب مباشرة حتى لا يدخل التطبيق قبل تأكيد البريد. */
export function setEmailVerifyPending(value: boolean) {
  touched = true
  pending = value
  AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => {})
  emit()
}

export async function hydrateEmailVerifyPending() {
  try {
    const stored = (await AsyncStorage.getItem(KEY)) === '1'
    if (touched) return
    pending = stored
    emit()
  } catch {}
}

export function useEmailVerifyPending(): boolean {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => pending,
  )
}
