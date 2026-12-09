import {useEffect, useRef, useState} from 'react'
import {Animated, Linking, Pressable, StyleSheet, View} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

import {useTheme} from '#/alf'
import {Message_Stroke2_Corner0_Rounded as MessageIcon} from '#/components/icons/Message'
import {IS_ANDROID} from '#/env'

import {getPublicSettings} from './api'
import {PX, palette} from './theme'

let cachedUrl = ''
let cachedAt = 0
const CACHE_MS = 60_000

async function loadSupportUrl(): Promise<string> {
  if (cachedUrl && Date.now() - cachedAt < CACHE_MS) return cachedUrl
  try {
    const {supportUrl} = await getPublicSettings()
    cachedUrl = /^https:\/\//i.test(supportUrl) ? supportUrl : ''
    cachedAt = Date.now()
  } catch {
    /* الشبكة غير متاحة: نُبقي آخر رابط معروف */
  }
  return cachedUrl
}

/**
 * زر عائم صغير للتواصل مع الدعم. الرابط يأتي من إعدادات المالك، ولا يُفتح
 * إلا إذا كان https حتى لا يتحول الزر إلى بوابة لروابط غير موثوقة.
 */
export function SupportFab({
  bottom = 96,
  side = 'right',
}: {
  bottom?: number
  side?: 'left' | 'right'
}) {
  const c = palette(useTheme().name)
  const insets = useSafeAreaInsets()
  const [url, setUrl] = useState(cachedUrl)
  const opacity = useRef(new Animated.Value(0)).current

  useEffect(() => {
    let alive = true
    void loadSupportUrl().then(next => {
      if (alive) setUrl(next)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: url ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start()
  }, [opacity, url])

  if (!url) return null

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        side === 'left' ? {left: 16} : {right: 16},
        {bottom: bottom + insets.bottom, opacity},
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="الدعم الفني"
        onPress={() => {
          void Linking.openURL(url).catch(() => {})
        }}
        style={({pressed}) => [
          styles.fab,
          {
            backgroundColor: PX.accent,
            borderColor: c.surface2,
            opacity: pressed ? 0.85 : 1,
          },
        ]}>
        <MessageIcon width={22} height={22} fill="#fff" />
        <View style={styles.dot} />
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    zIndex: 40,
    elevation: IS_ANDROID ? 12 : 0,
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 3},
  },
  dot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2EE6A8',
  },
})
