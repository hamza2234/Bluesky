import {useEffect, useRef, useState} from 'react'
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

import {useTheme} from '#/alf'
import {palette, PX} from './theme'
import {usePhoneXSession} from './usePhoneX'

const seenKey = (did: string) => `phonex_sub_seen_${did}`
const DAY = 86400000

type Seen = {expires: number; plan: string | null}

function formatDate(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`
}

function daysLabel(days: number): string {
  if (days === 1) return 'يوم واحد'
  if (days === 2) return 'يومان'
  if (days >= 3 && days <= 10) return `${days} أيام`
  if (days === 365) return 'سنة كاملة'
  return `${days} يومًا`
}

/**
 * نافذة احتفالية تُعرض مرة واحدة عند فتح التطبيق إذا منح المالك أيامًا جديدة.
 * المقارنة بما رآه المستخدم آخر مرة، فلا تتكرر النافذة بلا سبب.
 */
export function SubscriptionCelebration() {
  const c = palette(useTheme().name)
  const {did, subscription, hasSession} = usePhoneXSession()
  const [granted, setGranted] = useState<number | null>(null)
  const [expires, setExpires] = useState(0)
  const checkedRef = useRef('')

  const expiresAt = subscription?.expires_at ?? 0
  const active = !!subscription?.active

  useEffect(() => {
    if (!hasSession || !did || !expiresAt) return
    if (checkedRef.current === `${did}:${expiresAt}`) return
    checkedRef.current = `${did}:${expiresAt}`

    let alive = true
    void (async () => {
      let seen: Seen | null = null
      try {
        const raw = await AsyncStorage.getItem(seenKey(did))
        if (raw) seen = JSON.parse(raw) as Seen
      } catch {}

      if (!alive) return
      if (!seen || !seen.expires) {
        // أول مرة نرى الاشتراك: نسجّله دون احتفال، فالتجربة تلقائية.
        void AsyncStorage.setItem(
          seenKey(did),
          JSON.stringify({
            expires: expiresAt,
            plan: subscription?.plan ?? null,
          }),
        ).catch(() => {})
        return
      }
      const added = Math.round((expiresAt - seen.expires) / DAY)
      if (active && added >= 1) {
        setExpires(expiresAt)
        setGranted(added)
      } else {
        void AsyncStorage.setItem(
          seenKey(did),
          JSON.stringify({
            expires: expiresAt,
            plan: subscription?.plan ?? null,
          }),
        ).catch(() => {})
      }
    })()

    return () => {
      alive = false
    }
  }, [hasSession, did, expiresAt, active, subscription?.plan])

  const dismiss = () => {
    if (did) {
      void AsyncStorage.setItem(
        seenKey(did),
        JSON.stringify({expires: expiresAt, plan: subscription?.plan ?? null}),
      ).catch(() => {})
    }
    setGranted(null)
  }

  if (granted == null) return null

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <CelebrationCard
          c={c}
          days={granted}
          expires={expires}
          onClose={dismiss}
        />
      </View>
    </Modal>
  )
}

function CelebrationCard({
  c,
  days,
  expires,
  onClose,
}: {
  c: ReturnType<typeof palette>
  days: number
  expires: number
  onClose: () => void
}) {
  const pop = useRef(new Animated.Value(0)).current
  const shine = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.parallel([
      Animated.spring(pop, {
        toValue: 1,
        damping: 12,
        stiffness: 140,
        mass: 0.9,
        useNativeDriver: true,
      }),
      Animated.loop(
        Animated.sequence([
          Animated.timing(shine, {
            toValue: 1,
            duration: 1600,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(shine, {
            toValue: 0,
            duration: 1600,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ),
    ]).start()
  }, [pop, shine])

  const glow = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 0.6],
  })

  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: c.surface,
          borderColor: PX.gold + '66',
          opacity: pop,
          transform: [
            {
              scale: pop.interpolate({
                inputRange: [0, 1],
                outputRange: [0.85, 1],
              }),
            },
          ],
        },
      ]}>
      <View style={styles.badgeWrap}>
        <Animated.View
          style={[styles.glow, {backgroundColor: PX.gold, opacity: glow}]}
        />
        <View style={[styles.badge, {backgroundColor: PX.gold}]}>
          <Text style={styles.badgeText}>🎁</Text>
        </View>
      </View>

      <Text style={[styles.title, {color: c.text}]}>مبروك! 🎉</Text>
      <Text style={[styles.lead, {color: c.text}]}>حصلت على اشتراك</Text>
      <Text style={[styles.days, {color: PX.gold}]}>{daysLabel(days)}</Text>

      <View style={[styles.pill, {backgroundColor: c.surface2}]}>
        <Text style={[styles.pillText, {color: c.dim}]}>
          ينتهي في {formatDate(expires)}
        </Text>
      </View>

      <View style={styles.perks}>
        <Perk c={c} icon="🔧" text="توافقات الأجهزة بلا حدود" />
        <Perk c={c} icon="🗂️" text="كل المخططات مفتوحة" />
        <Perk c={c} icon="▶️" text="ريلز ومحتوى بلا قيود" />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="ابدأ استخدام الاشتراك"
        accessibilityHint="يغلق نافذة التهنئة"
        onPress={onClose}
        style={({pressed}) => [
          styles.cta,
          {backgroundColor: PX.accent, opacity: pressed ? 0.85 : 1},
        ]}>
        <Text style={styles.ctaText}>يلّا نبدأ</Text>
      </Pressable>
    </Animated.View>
  )
}

function Perk({
  c,
  icon,
  text,
}: {
  c: ReturnType<typeof palette>
  icon: string
  text: string
}) {
  return (
    <View style={styles.perk}>
      <Text style={styles.perkIcon}>{icon}</Text>
      <Text style={[styles.perkText, {color: c.text}]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: PX.r.xl,
    borderWidth: 1.4,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    alignItems: 'center',
  },
  badgeWrap: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  glow: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {fontSize: 34},
  title: {fontSize: 26, fontWeight: '900', marginBottom: 4},
  lead: {fontSize: 16, fontWeight: '700', opacity: 0.85},
  days: {fontSize: 30, fontWeight: '900', marginTop: 2, marginBottom: 10},
  pill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 16,
  },
  pillText: {fontSize: 13, fontWeight: '700'},
  perks: {alignSelf: 'stretch', gap: 8, marginBottom: 18},
  perk: {flexDirection: 'row', alignItems: 'center', gap: 10},
  perkIcon: {fontSize: 16},
  perkText: {fontSize: 14, fontWeight: '600', flex: 1, textAlign: 'right'},
  cta: {
    alignSelf: 'stretch',
    borderRadius: PX.r.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaText: {color: '#fff', fontSize: 16, fontWeight: '900'},
})
