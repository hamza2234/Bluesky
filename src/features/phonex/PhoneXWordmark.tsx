import {useEffect} from 'react'
import {StyleSheet, View} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'

import {BRAND_ORANGE} from '#/view/icons/Logo'
import {Text} from '#/components/Typography'

const WORD = ['P', 'h', 'o', 'n', 'e', 'X']
const STAGGER = 55

function Letter({char, index}: {char: string; index: number}) {
  const enter = useSharedValue(0)
  const float = useSharedValue(0)

  useEffect(() => {
    enter.value = withDelay(
      index * STAGGER,
      withSpring(1, {damping: 11, stiffness: 190, mass: 0.55}),
    )
    float.value = withDelay(
      index * STAGGER + 700,
      withRepeat(
        withSequence(
          withTiming(1, {duration: 1200, easing: Easing.inOut(Easing.quad)}),
          withTiming(0, {duration: 1200, easing: Easing.inOut(Easing.quad)}),
        ),
        -1,
      ),
    )
  }, [enter, float, index])

  const style = useAnimatedStyle(() => {
    const e = enter.value
    return {
      opacity: e,
      transform: [
        {translateY: (1 - e) * -46 - float.value * 3},
        {rotateZ: `${(1 - e) * -34}deg`},
        {scale: 0.55 + 0.45 * e},
      ],
    }
  })

  return (
    <Animated.View style={style}>
      <Text style={styles.letter}>{char}</Text>
    </Animated.View>
  )
}

/**
 * شعار «PhoneX» المتحرك: الحروف تهبط واحدًا بعد الآخر وتثبت، ثم تطفو بهدوء.
 */
export function PhoneXWordmark() {
  return (
    <View
      style={styles.row}
      accessibilityRole="image"
      accessibilityLabel="PhoneX"
      accessibilityHint="شعار التطبيق">
      {WORD.map((c, i) => (
        <Letter key={`${c}-${i}`} char={c} index={i} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  /* الاتجاه مثبّت LTR: الواجهة عربية RTL، ولولا التثبيت ظهرت الحروف معكوسة
     (X e n o h P) لأن الصف يُرتَّب من اليمين. */
  row: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'flex-end',
    marginTop: 10,
  },
  letter: {
    writingDirection: 'ltr',
    color: BRAND_ORANGE,
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: 1,
    lineHeight: 52,
    textShadowColor: 'rgba(255,122,24,0.35)',
    textShadowOffset: {width: 0, height: 3},
    textShadowRadius: 14,
  },
})
