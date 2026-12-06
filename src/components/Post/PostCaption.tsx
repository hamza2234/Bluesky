import {useCallback, useState} from 'react'
import {
  type GestureResponderEvent,
  LayoutAnimation,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native'
import {type RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {useLingui} from '@lingui/react/macro'

import {HITSLOP_10} from '#/lib/constants'
import {useIsRTL} from '#/lib/rtl'
import {countLines} from '#/lib/strings/helpers'
import {atoms as a, type TextStyleProp, useTheme} from '#/alf'
import {Button} from '#/components/Button'
import {RichText} from '#/components/RichText'
import {Text} from '#/components/Typography'

const DEFAULT_COLLAPSED_LINES = 4
const DEFAULT_COLLAPSED_CHARS = 180

export function PostCaption({
  richText,
  authorHandle,
  testID,
  style,
  textStyle,
  suffix,
  suffixOffset,
  collapsedLines = DEFAULT_COLLAPSED_LINES,
  collapsedChars = DEFAULT_COLLAPSED_CHARS,
}: {
  richText: RichTextAPI
  authorHandle: string
  testID?: string
  style?: StyleProp<ViewStyle>
  textStyle?: TextStyleProp['style']
  suffix?: React.ReactNode
  suffixOffset?: number
  collapsedLines?: number
  collapsedChars?: number
}) {
  const t = useTheme()
  const isRTL = useIsRTL()
  const {t: l} = useLingui()
  const [expanded, setExpanded] = useState(false)
  const [measuredLines, setMeasuredLines] = useState(0)
  const [measured, setMeasured] = useState(false)
  const isCustomLineLimit = collapsedLines !== DEFAULT_COLLAPSED_LINES

  const canCollapse = isCustomLineLimit
    ? (measured && measuredLines > collapsedLines) ||
      richText.text.length > collapsedChars
    : countLines(richText.text) + 1 > collapsedLines ||
      richText.text.length > collapsedChars
  const collapsed = canCollapse && !expanded

  const onPressToggle = useCallback(
    (event: GestureResponderEvent) => {
      event.stopPropagation()
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
      setExpanded(value => !value)
    },
    [setExpanded],
  )

  if (!richText.text) return null

  return (
    <View style={[a.mb_2xs, style]}>
      <RichText
        enableTags
        testID={testID}
        value={richText}
        numberOfLines={collapsed ? collapsedLines : undefined}
        style={[
          a.flex_1,
          a.text_md,
          isRTL && {textAlign: 'right', writingDirection: 'rtl'},
          textStyle,
        ]}
        authorHandle={authorHandle}
        shouldProxyLinks={true}
        suffixOffset={suffixOffset}
        suffix={!collapsed ? suffix : undefined}
      />
      {isCustomLineLimit && !measured && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[a.absolute, {left: 0, right: 0, top: 0, opacity: 0}]}>
          <RichText
            value={richText}
            style={[
              a.text_md,
              isRTL && {textAlign: 'right', writingDirection: 'rtl'},
              textStyle,
            ]}
            authorHandle={authorHandle}
            shouldProxyLinks={true}
            onTextLayout={evt => {
              setMeasuredLines(evt.nativeEvent.lines.length)
              setMeasured(true)
            }}
          />
        </View>
      )}
      {canCollapse && (
        <Button
          label={expanded ? l`Hide` : l`Show more`}
          onPress={onPressToggle}
          hitSlop={HITSLOP_10}
          style={[a.self_start]}>
          {({pressed, hovered}) => (
            <Text
              style={[
                a.text_sm,
                a.leading_snug,
                t.atoms.text_link,
                {
                  opacity: pressed ? 0.6 : 1,
                  textDecorationLine: hovered ? 'underline' : undefined,
                },
              ]}>
              {expanded ? l`Hide` : l`Show more`}
            </Text>
          )}
        </Button>
      )}
    </View>
  )
}
