import {type StyleProp, View, type ViewStyle} from 'react-native'

import {Logomark} from '#/view/icons/Logomark'
import {Logotype} from '#/view/icons/Logotype'

export function LogomarkWithType({
  fill,
  width = 32,
  style,
}: {
  fill?: string
  width?: number
  style?: StyleProp<ViewStyle>
}) {
  const size = Number(width)

  return (
    <View
      style={[
        {flexDirection: 'row', alignItems: 'center', gap: size * 0.08},
        style,
      ]}>
      <Logomark width={size * 0.3} fill={fill} />
      <Logotype width={size * 0.72} fill={fill} />
    </View>
  )
}
