import {type TextStyle} from 'react-native'

import {usePalette} from '#/lib/hooks/usePalette'
import {Text} from '#/components/Typography'

export function Logotype({
  fill,
  width = 32,
  style,
}: {
  fill?: string
  width?: number
  style?: TextStyle
}) {
  const pal = usePalette('default')
  const size = Number(width)

  return (
    <Text
      style={[
        {
          fontSize: size * 0.42,
          lineHeight: size * 0.52,
          fontWeight: '800',
          letterSpacing: -size * 0.014,
          color: fill || pal.text.color,
          includeFontPadding: false,
        },
        style,
      ]}>
      story
    </Text>
  )
}
