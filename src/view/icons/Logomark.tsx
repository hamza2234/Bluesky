import Svg, {
  Circle,
  G,
  Path,
  type PathProps,
  type SvgProps,
} from 'react-native-svg'

import {usePalette} from '#/lib/hooks/usePalette'

const ratio = 1

export function Logomark({
  fill,
  ...rest
}: {fill?: PathProps['fill']} & SvgProps) {
  const pal = usePalette('default')
  // @ts-expect-error it's fiiiiine
  const size = parseInt(rest.width || 32)

  return (
    <Svg
      fill="none"
      viewBox="0 0 64 64"
      {...rest}
      width={size}
      height={Number(size) * ratio}>
      <G transform="scale(0.0625)">
        <Circle
          cx={512}
          cy={512}
          r={318}
          stroke={fill || pal.text.color}
          strokeWidth={40}
          opacity={0.35}
        />
        <Path
          fill="none"
          stroke={fill || pal.text.color}
          strokeWidth={84}
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M646 372 C618 320 548 300 486 318 C410 340 372 414 404 474 C430 524 496 540 556 556 C620 573 668 606 664 664 C660 730 588 762 518 748 C458 736 412 700 392 650"
        />
      </G>
    </Svg>
  )
}
