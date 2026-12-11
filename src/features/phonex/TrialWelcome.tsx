import {useEffect, useRef, useState} from 'react'
import {
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Svg, {Circle, Path, Rect} from 'react-native-svg'
import AsyncStorage from '@react-native-async-storage/async-storage'

import {useTheme} from '#/alf'
import {getPublicSettings} from './api'
import {palette, PX} from './theme'
import {usePhoneXSession} from './usePhoneX'

const DAY = 86400000
const seenKey = (did: string) => `phonex_welcome_${did}`

function daysLabel(days: number): string {
  if (days === 1) return 'يوم واحد'
  if (days === 2) return 'يومان'
  if (days >= 3 && days <= 10) return `${days} أيام`
  if (days === 365) return 'سنة كاملة'
  return `${days} يومًا`
}

/**
 * نافذة الترحيب بعد إنشاء الحساب: تُظهر أيام التجربة التي منحها المالك،
 * وزر تواصل مع الدعم للتفعيل. لا تُعرض إطلاقًا إذا كانت أيام التجربة صفرًا
 * ولا تتكرر للحساب نفسه.
 */
export function TrialWelcome() {
  const t = useTheme()
  const c = palette(t.name)
  const {did, subscription, hasSession} = usePhoneXSession()
  const [days, setDays] = useState(0)
  const [supportUrl, setSupportUrl] = useState('')
  const [open, setOpen] = useState(false)

  const plan = subscription?.plan ?? null
  const active = !!subscription?.active
  const expiresAt = subscription?.expires_at ?? 0

  useEffect(() => {
    if (!hasSession || !did || !active || plan !== 'trial' || !expiresAt) return
    let alive = true
    void (async () => {
      const [seen, settings] = await Promise.all([
        AsyncStorage.getItem(seenKey(did)).catch(() => null),
        getPublicSettings().catch(() => ({trialDays: 0, supportUrl: ''})),
      ])
      if (!alive || seen) return
      if (settings.trialDays <= 0) return
      const left = Math.max(1, Math.ceil((expiresAt - Date.now()) / DAY))
      setSupportUrl(/^https:\/\//i.test(settings.supportUrl) ? settings.supportUrl : '')
      setDays(left)
      setOpen(true)
    })()
    return () => {
      alive = false
    }
  }, [hasSession, did, active, plan, expiresAt])

  const close = () => {
    setOpen(false)
    if (did) {
      void AsyncStorage.setItem(seenKey(did), String(Date.now())).catch(() => {})
    }
  }

  if (!open) return null

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Card
          c={c}
          accent={t.palette.primary_500}
          days={days}
          supportUrl={supportUrl}
          onClose={close}
        />
      </View>
    </Modal>
  )
}

function GiftArt({accent}: {accent: string}) {
  return (
    <Svg width={124} height={124} viewBox="0 0 120 120">
      <Circle cx={60} cy={62} r={54} fill={accent} opacity={0.12} />
      <Circle cx={60} cy={62} r={40} fill={accent} opacity={0.1} />
      {/* جسم الهدية */}
      <Rect x={30} y={52} width={60} height={46} rx={8} fill={accent} />
      <Rect x={30} y={52} width={60} height={46} rx={8} fill="#000" opacity={0.08} />
      {/* الغطاء */}
      <Rect x={25} y={42} width={70} height={16} rx={6} fill={accent} />
      <Rect x={25} y={42} width={70} height={16} rx={6} fill="#fff" opacity={0.22} />
      {/* الشريط */}
      <Rect x={54} y={42} width={12} height={56} fill="#fff" opacity={0.85} />
      {/* العقدة */}
      <Path
        d="M60 44c-10 0-18-6-18-12s8-9 12-5 6 9 6 17z"
        fill="#fff"
        opacity={0.9}
      />
      <Path
        d="M60 44c10 0 18-6 18-12s-8-9-12-5-6 9-6 17z"
        fill="#fff"
        opacity={0.75}
      />
      {/* لمعات */}
      <Circle cx={22} cy={34} r={3} fill={accent} opacity={0.55} />
      <Circle cx={100} cy={30} r={2.4} fill={accent} opacity={0.45} />
      <Circle cx={104} cy={72} r={2} fill={accent} opacity={0.4} />
    </Svg>
  )
}

function Card({
  c,
  accent,
  days,
  supportUrl,
  onClose,
}: {
  c: ReturnType<typeof palette>
  accent: string
  days: number
  supportUrl: string
  onClose: () => void
}) {
  const pop = useRef(new Animated.Value(0)).current
  const float = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.parallel([
      Animated.spring(pop, {
        toValue: 1,
        damping: 13,
        stiffness: 150,
        mass: 0.85,
        useNativeDriver: true,
      }),
      Animated.loop(
        Animated.sequence([
          Animated.timing(float, {
            toValue: 1,
            duration: 1800,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(float, {
            toValue: 0,
            duration: 1800,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ),
    ]).start()
  }, [pop, float])

  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: c.surface,
          borderColor: accent + '55',
          opacity: pop,
          transform: [
            {scale: pop.interpolate({inputRange: [0, 1], outputRange: [0.88, 1]})},
          ],
        },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="إغلاق نافذة الترحيب"
        accessibilityHint="يغلق النافذة ويمكنك العودة لاحقًا"
        onPress={onClose}
        hitSlop={12}
        style={styles.close}>
        <Text style={[styles.closeText, {color: c.dim}]}>✕</Text>
      </Pressable>

      <Animated.View
        style={{
          transform: [
            {
              translateY: float.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -6],
              }),
            },
          ],
        }}>
        <GiftArt accent={accent} />
      </Animated.View>

      <Text style={[styles.title, {color: c.text}]}>أهلاً بك في فون إكس</Text>
      <Text style={[styles.lead, {color: c.dim}]}>
        تم تفعيل فترتك التجريبية المجانية
      </Text>

      <View style={[styles.daysPill, {backgroundColor: accent + '1A'}]}>
        <Text style={[styles.days, {color: accent}]}>{daysLabel(days)}</Text>
      </View>

      <View style={[styles.perks, {backgroundColor: c.surface2}]}>
        <Perk c={c} text="توافقات الأجهزة بلا حدود" />
        <Perk c={c} text="كل المخططات مفتوحة" />
        <Perk c={c} text="ريلز ومحتوى بلا قيود" />
      </View>

      <Text style={[styles.note, {color: c.dim}]}>
        للتفعيل الكامل بعد انتهاء الفترة تواصل مع الدعم.
      </Text>

      {supportUrl ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="تواصل مع الدعم"
          accessibilityHint="يفتح محادثة الدعم لتفعيل التطبيق"
          onPress={() => {
            void Linking.openURL(supportUrl).catch(() => {})
            onClose()
          }}
          style={({pressed}) => [
            styles.cta,
            {backgroundColor: accent, opacity: pressed ? 0.85 : 1},
          ]}>
          <Text style={styles.ctaText}>تواصل مع الدعم</Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="ابدأ الآن"
        accessibilityHint="يغلق النافذة ويبدأ الاستخدام"
        onPress={onClose}
        style={({pressed}) => [styles.ghost, {opacity: pressed ? 0.7 : 1}]}>
        <Text style={[styles.ghostText, {color: c.dim}]}>ابدأ الآن</Text>
      </Pressable>
    </Animated.View>
  )
}

function Perk({c, text}: {c: ReturnType<typeof palette>; text: string}) {
  return (
    <View style={styles.perk}>
      <View style={[styles.tick, {backgroundColor: PX.ok}]}>
        <Text style={styles.tickText}>✓</Text>
      </View>
      <Text style={[styles.perkText, {color: c.text}]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.74)',
    paddingHorizontal: 22,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    borderWidth: 1.2,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 18,
    alignItems: 'center',
    elevation: 12,
  },
  close: {position: 'absolute', top: 10, left: 12, padding: 6, zIndex: 5},
  closeText: {fontSize: 18, fontWeight: '900'},
  title: {fontSize: 23, fontWeight: '900', marginTop: 6},
  lead: {fontSize: 14.5, fontWeight: '600', marginTop: 4, textAlign: 'center'},
  daysPill: {
    marginTop: 12,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  days: {fontSize: 20, fontWeight: '900'},
  perks: {
    alignSelf: 'stretch',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 9,
    marginTop: 16,
  },
  perk: {flexDirection: 'row', alignItems: 'center', gap: 10},
  tick: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickText: {color: '#06231a', fontSize: 12, fontWeight: '900'},
  perkText: {fontSize: 13.5, fontWeight: '700', flex: 1, textAlign: 'right'},
  note: {
    fontSize: 12.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 14,
    marginBottom: 4,
  },
  cta: {
    alignSelf: 'stretch',
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  ctaText: {color: '#fff', fontSize: 15.5, fontWeight: '900'},
  ghost: {paddingVertical: 12, alignSelf: 'stretch', alignItems: 'center'},
  ghostText: {fontSize: 13.5, fontWeight: '700'},
})
