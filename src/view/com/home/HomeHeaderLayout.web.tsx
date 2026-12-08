import {type JSX} from 'react'
import {View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'

import {HITSLOP_10} from '#/lib/constants'
import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {useIsRTL} from '#/lib/rtl'
import {useUnreadNotifications} from '#/state/queries/notifications/unread'
import {useSession} from '#/state/session'
import {useShellHeaderLayout} from '#/state/shell/shell-layout'
import {HomeHeaderLayoutMobile} from '#/view/com/home/HomeHeaderLayoutMobile'
import {SubscriptionIcon} from '#/features/phonex/SubscriptionIcon'
import {Logo} from '#/view/icons/Logo'
import {useLogoVariant} from '#/view/icons/useLogoVariant'
import {atoms as a, useBreakpoints, useGutters, useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {
  Bell_Filled_Corner0_Rounded as BellFilled,
  Bell_Stroke2_Corner0_Rounded as Bell,
} from '#/components/icons/Bell'
import {PlusLarge_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {useAnalytics} from '#/analytics'

export function HomeHeaderLayout(props: {
  children: React.ReactNode
  tabBarAnchor: JSX.Element | null | undefined
}) {
  const {gtMobile} = useBreakpoints()
  if (!gtMobile) {
    return <HomeHeaderLayoutMobile {...props} />
  } else {
    return <HomeHeaderLayoutDesktopAndTablet {...props} />
  }
}

function HomeHeaderLayoutDesktopAndTablet({
  children,
  tabBarAnchor,
}: {
  children: React.ReactNode
  tabBarAnchor: JSX.Element | null | undefined
}) {
  const t = useTheme()
  const {onLayout} = useShellHeaderLayout()
  const {hasSession} = useSession()
  const notificationCount = useUnreadNotifications()
  const isRTL = useIsRTL()
  const {_} = useLingui()
  const ax = useAnalytics()
  const logoVariant = useLogoVariant()
  const gutters = useGutters([0, 'base'])
  const {openComposer} = useOpenComposer()

  return (
    <>
      {hasSession && (
        <Layout.Center>
          <View style={a.px_sm}>
            <View
              style={[
                a.flex_row,
                a.align_center,
                gutters,
                a.pt_md,
                t.atoms.bg,
              ]}>
              <View
                style={[
                  a.flex_1,
                  a.flex_row,
                  a.align_center,
                  {flexDirection: isRTL ? 'row-reverse' : 'row'},
                ]}>
                <Link
                  to="/notifications"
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
                  style={[a.justify_center]}>
                  <View>
                    <ButtonIcon
                      icon={notificationCount ? BellFilled : Bell}
                      size="lg"
                    />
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
                <View style={[a.flex_1, a.align_center, a.justify_center]}>
                  <Logo width={logoVariant === 'kawaii' ? 60 : 28} />
                </View>
                <SubscriptionIcon size={24} />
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
                  style={[a.justify_center]}>
                  <ButtonIcon icon={Plus} size="md" />
                </Button>
              </View>
            </View>
          </View>
        </Layout.Center>
      )}
      {tabBarAnchor}
      <Layout.Center
        style={[a.sticky, a.z_10, a.align_center, t.atoms.bg, {top: 0}]}
        onLayout={onLayout}>
        {children}
      </Layout.Center>
    </>
  )
}
