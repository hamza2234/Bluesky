import {View} from 'react-native'
import Animated from 'react-native-reanimated'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {LinearGradient} from 'expo-linear-gradient'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {useNavigation} from '@react-navigation/native'

import {HITSLOP_10} from '#/lib/constants'
import {PressableScale} from '#/lib/custom-animations/PressableScale'
import {useHaptics} from '#/lib/haptics'
import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {type NavigationProp} from '#/lib/routes/types'
import {useIsRTL} from '#/lib/rtl'
import {emitSoftReset} from '#/state/events'
import {useUnreadMessageCount} from '#/state/queries/messages/list-conversations'
import {useUnreadNotifications} from '#/state/queries/notifications/unread'
import {useSession} from '#/state/session'
import {useShellHeaderLayout} from '#/state/shell/shell-layout'
import {useHomeHeaderTransform} from '#/view/com/util/MainScrollProvider'
import {Logo} from '#/view/icons/Logo'
import {
  atoms as a,
  useBreakpoints,
  useTheme,
  utils,
  type ViewStyleProp,
} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {
  Bell_Filled_Corner0_Rounded as BellFilled,
  Bell_Stroke2_Corner0_Rounded as Bell,
} from '#/components/icons/Bell'
import {
  Message_Stroke2_Corner0_Rounded as Message,
  Message_Stroke2_Corner0_Rounded_Filled as MessageFilled,
} from '#/components/icons/Message'
import {PlusLarge_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {useAnalytics} from '#/analytics'
import {SubscriptionIcon} from '#/features/phonex/SubscriptionIcon'
import {IS_DEV, IS_LIQUID_GLASS, IS_NATIVE} from '#/env'

export function HomeHeaderLayoutMobile({
  children,
}: {
  children: React.ReactNode
  tabBarAnchor: React.ReactElement | null | undefined
}) {
  const t = useTheme()
  const {_} = useLingui()
  const ax = useAnalytics()
  const {onLayout} = useShellHeaderLayout()
  const insets = useSafeAreaInsets()
  const headerMinimalShellTransform = useHomeHeaderTransform()
  const {hasSession} = useSession()
  const notificationCount = useUnreadNotifications()
  const unreadMessages = useUnreadMessageCount()
  const haptics = useHaptics()
  const {navigate} = useNavigation<NavigationProp>()
  const {gtMobile} = useBreakpoints()
  const isRTL = useIsRTL()
  const {openComposer} = useOpenComposer()

  /*
   * On tablets, stay inside the center column like `NativeCenterBorders`, so
   * the header doesn't cover the column's borders or swallow touches on either
   * side of it
   */
  const widthStyle = gtMobile
    ? [a.w_full, a.self_center, {maxWidth: Layout.CENTER_COLUMN_WIDTH}]
    : {left: 0, right: 0}

  const notificationSlot = hasSession ? (
    <Layout.Header.Slot>
      <Link
        testID="viewHeaderNotificationsBtn"
        to={{screen: 'Notifications'}}
        hitSlop={HITSLOP_10}
        label={_(msg`Notifications`)}
        size="small"
        variant="ghost"
        color="secondary"
        shape="square"
        onPress={() => {
          ax.metric('nav:click', {
            item: 'notifications',
            surface: 'topBar',
          })
        }}
        style={[a.justify_center, a.bg_transparent]}>
        <View>
          <ButtonIcon icon={notificationCount ? BellFilled : Bell} size="lg" />
          {notificationCount ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: t.palette.primary_500,
              }}
            />
          ) : null}
        </View>
      </Link>
    </Layout.Header.Slot>
  ) : (
    <Layout.Header.Slot />
  )

  const hasUnreadMessages = unreadMessages.count > 0 || unreadMessages.hasNew

  const messagesSlot = hasSession ? (
    <Layout.Header.Slot>
      <Link
        testID="viewHeaderMessagesBtn"
        to={{screen: 'Messages'}}
        hitSlop={HITSLOP_10}
        label={_(msg`Chat`)}
        size="small"
        variant="ghost"
        color="secondary"
        shape="square"
        onPress={() => {
          ax.metric('nav:click', {
            item: 'chat',
            surface: 'topBar',
          })
        }}
        style={[a.justify_center, a.bg_transparent]}>
        <View>
          <ButtonIcon
            icon={hasUnreadMessages ? MessageFilled : Message}
            size="lg"
          />
          {hasUnreadMessages ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: t.palette.primary_500,
              }}
            />
          ) : null}
        </View>
      </Link>
    </Layout.Header.Slot>
  ) : (
    <Layout.Header.Slot />
  )

  const composeSlot = hasSession ? (
    <Layout.Header.Slot>
      <Button
        testID="viewHeaderComposeBtn"
        label={_(msg`Compose new post`)}
        size="small"
        variant="ghost"
        color="secondary"
        shape="round"
        onPress={() => {
          ax.metric('nav:click', {item: 'compose', surface: 'topBar'})
          openComposer({logContext: 'Fab'})
        }}
        style={[a.justify_center, a.bg_transparent]}>
        <ButtonIcon icon={Plus} size="md" />
      </Button>
    </Layout.Header.Slot>
  ) : (
    <Layout.Header.Slot />
  )

  const subscriptionSlot = (
    <Layout.Header.Slot>
      <SubscriptionIcon size={24} />
    </Layout.Header.Slot>
  )

  const centerLogo = (
    <View style={[a.flex_1, a.align_center]}>
      <PressableScale
        targetScale={0.9}
        onPress={() => {
          if (IS_DEV) {
            navigate('Debug')
          } else {
            haptics.tap()
            emitSoftReset()
          }
        }}>
        <Logo width={30} />
      </PressableScale>
    </View>
  )

  return (
    <>
      {/*
       * The feed scrolls under the status bar, where liquid glass blurs it with
       * a scroll edge effect (see `HomeTabNavigator`). Elsewhere, fade it out
       * so the status bar stays legible once the header hides. The header
       * covers it while shown
       */}
      {IS_NATIVE && !IS_LIQUID_GLASS && <StatusBarFade style={widthStyle} />}
      <Animated.View
        style={[
          a.fixed,
          a.z_10,
          t.atoms.bg,
          {top: 0},
          widthStyle,
          IS_NATIVE && {paddingTop: insets.top},
          headerMinimalShellTransform,
        ]}
        onLayout={onLayout}>
        <View style={a.px_sm}>
          <Layout.Header.Outer noBottomBorder>
            {isRTL ? (
              <>
                {notificationSlot}
                <Layout.Header.Slot />
                {centerLogo}
                {subscriptionSlot}
                {composeSlot}
                {messagesSlot}
              </>
            ) : (
              <>
                {messagesSlot}
                {composeSlot}
                {subscriptionSlot}
                {centerLogo}
                <Layout.Header.Slot />
                {notificationSlot}
              </>
            )}
          </Layout.Header.Outer>
        </View>
        {children}
      </Animated.View>
    </>
  )
}

/**
 * Opacity of the fade behind the status bar, down its height: e^(-4x^2),
 * rescaled to reach 0 at the bottom. It holds up behind the status bar's icons,
 * then tails off with no visible edge. Sampled, as a gradient only
 * interpolates linearly between its stops
 */
const STATUS_BAR_FADE_STOPS = Array.from({length: 11}, (_, i) => {
  const x = i / 10
  const end = Math.exp(-4)
  return {location: x, opacity: (Math.exp(-4 * x * x) - end) / (1 - end)}
})

/**
 * The background fading out from behind the status bar, as far below it as
 * it is tall.
 */
function StatusBarFade({style}: ViewStyleProp) {
  const t = useTheme()
  const {top} = useSafeAreaInsets()
  return (
    <LinearGradient
      // Android doesn't pick up new colors when the theme changes
      key={t.name}
      pointerEvents="none"
      style={[a.fixed, a.z_10, {top: 0, height: top * 2}, style]}
      start={[0.5, 0]}
      end={[0.5, 1]}
      colors={
        STATUS_BAR_FADE_STOPS.map(stop =>
          utils.alpha(t.atoms.bg.backgroundColor, stop.opacity),
        ) as [string, string, ...string[]]
      }
      locations={
        STATUS_BAR_FADE_STOPS.map(stop => stop.location) as [
          number,
          number,
          ...number[],
        ]
      }
    />
  )
}
