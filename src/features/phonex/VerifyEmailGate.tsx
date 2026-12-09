import {useEffect, useRef, useState} from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

import {usePdsClient, useSession, useSessionApi} from '#/state/session'
import {useTheme} from '#/alf'
import {com} from '#/lexicons'
import {
  hydrateEmailVerifyPending,
  setEmailVerifyPending,
  useEmailVerifyPending,
} from './emailGate'
import {palette, PX} from './theme'

const POLL_MS = 4000

/** يقبل الرمز وحده أو رابط الرسالة كاملًا. */
function extractToken(raw: string): string {
  const value = raw.trim()
  const match = value.match(/[?&]token=([^&\s]+)/)
  if (match) return decodeURIComponent(match[1])
  return value
}

/**
 * نافذة التأكيد التي تظهر بعد إنشاء الحساب ولا تُغلق حتى يُؤكَّد البريد، فلا
 * يدخل المستخدم التطبيق ثم يؤكد لاحقًا.
 */
export function VerifyEmailGate() {
  const t = useTheme()
  const c = palette(t.name)
  const insets = useSafeAreaInsets()
  const {currentAccount} = useSession()
  const {partialRefreshSession, logoutCurrentAccount} = useSessionApi()
  const pdsClient = usePdsClient()
  const pending = useEmailVerifyPending()

  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [resentAt, setResentAt] = useState(0)
  const sentOnce = useRef(false)

  const visible = pending && !!currentAccount && !currentAccount.emailConfirmed

  useEffect(() => {
    void hydrateEmailVerifyPending()
  }, [])

  // نراقب الحساب، فمتى أكّد المستخدم من الرابط دخل التطبيق بلا خطوة إضافية.
  useEffect(() => {
    if (!visible) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      try {
        await partialRefreshSession()
      } catch {}
      if (!cancelled) timer = setTimeout(() => void tick(), POLL_MS)
    }
    timer = setTimeout(() => void tick(), POLL_MS)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [visible, partialRefreshSession])

  useEffect(() => {
    if (pending && currentAccount?.emailConfirmed) {
      setEmailVerifyPending(false)
    }
  }, [pending, currentAccount?.emailConfirmed])

  useEffect(() => {
    // كل حساب يبدأ من جديد: رسالة التأكيد تُطلب مرة واحدة لكل حساب.
    sentOnce.current = false
  }, [currentAccount?.did])

  useEffect(() => {
    if (!visible || sentOnce.current || !currentAccount?.email) return
    sentOnce.current = true
    pdsClient.call(com.atproto.server.requestEmailConfirmation).catch(() => {})
  }, [visible, currentAccount?.email, pdsClient])

  async function onResend() {
    setError(null)
    setInfo(null)
    setBusy(true)
    try {
      await pdsClient.call(com.atproto.server.requestEmailConfirmation)
      setResentAt(Date.now())
      setInfo('أُرسلت رسالة جديدة. تحقق من صندوق الوارد والبريد المزعج.')
    } catch {
      setError('تعذّر إرسال الرسالة الآن. حاول بعد قليل.')
    } finally {
      setBusy(false)
    }
  }

  async function onConfirm() {
    const token = extractToken(code)
    if (!token) {
      setError('الصق رمز التأكيد من الرسالة.')
      return
    }
    setError(null)
    setInfo(null)
    setBusy(true)
    try {
      await pdsClient.call(com.atproto.server.confirmEmail, {
        email: (currentAccount?.email ?? '').trim(),
        token,
      })
      await partialRefreshSession()
      setEmailVerifyPending(false)
    } catch {
      setError('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا.')
    } finally {
      setBusy(false)
    }
  }

  if (!visible) return null

  return (
    <Modal
      visible
      transparent={false}
      animationType="fade"
      onRequestClose={() => {}}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.root,
          {backgroundColor: c.bg, paddingTop: insets.top + 24},
        ]}>
        <Text style={[styles.title, {color: c.text}]}>
          تأكيد البريد الإلكتروني
        </Text>
        <Text style={[styles.body, {color: c.dim}]}>
          أرسلنا رمز التأكيد إلى {currentAccount?.email || 'بريدك'}. الصقه هنا
          لإكمال إنشاء الحساب والدخول.
        </Text>

        <TextInput
          value={code}
          onChangeText={setCode}
          accessibilityLabel="رمز تأكيد البريد"
          accessibilityHint="الصق رمز التأكيد الذي وصلك في الرسالة"
          placeholder="رمز التأكيد أو رابط الرسالة"
          placeholderTextColor={c.dim}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[
            styles.input,
            {
              color: c.text,
              borderColor: c.surface2,
              backgroundColor: c.surface,
            },
          ]}
        />

        {error ? (
          <Text style={[styles.error, {color: PX.danger}]}>{error}</Text>
        ) : null}
        {info ? (
          <Text style={[styles.info, {color: PX.accent}]}>{info}</Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={onConfirm}
          disabled={busy}
          style={[
            styles.primary,
            {backgroundColor: PX.accent, opacity: busy ? 0.6 : 1},
          ]}>
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>تأكيد ودخول</Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onResend}
          disabled={busy}
          style={styles.secondary}>
          <Text style={[styles.secondaryText, {color: c.text}]}>
            {resentAt
              ? 'إرسال الرمز مرة أخرى'
              : 'لم يصلني الرمز — أرسله مرة أخرى'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => logoutCurrentAccount('Settings')}
          style={styles.secondary}>
          <Text style={[styles.secondaryText, {color: c.dim}]}>
            تسجيل الخروج
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {flex: 1, paddingHorizontal: 24},
  title: {fontSize: 24, fontWeight: '900', marginBottom: 10},
  body: {fontSize: 15, lineHeight: 24, marginBottom: 18},
  input: {
    borderWidth: 1.2,
    borderRadius: PX.r.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    textAlign: 'left',
  },
  error: {marginTop: 10, fontSize: 14, fontWeight: '700'},
  info: {marginTop: 10, fontSize: 14, fontWeight: '700'},
  primary: {
    marginTop: 18,
    borderRadius: PX.r.md,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryText: {color: '#fff', fontSize: 16, fontWeight: '900'},
  secondary: {marginTop: 14, alignItems: 'center', paddingVertical: 8},
  secondaryText: {fontSize: 14, fontWeight: '700'},
})
