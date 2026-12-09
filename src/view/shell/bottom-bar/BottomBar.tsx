import {type JSX, useCallback} from 'react'
import {type GestureResponderEvent, StyleSheet, View} from 'react-native'
import Animated from 'react-native-reanimated'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {Trans, useLingui} from '@lingui/react/macro'
import {type BottomTabBarProps} from '@react-navigation/bottom-tabs'
import {StackActions} from '@react-navigation/native'

import {PressableScale} from '#/lib/custom-animations/PressableScale'
import {useHaptics} from '#/lib/haptics'
import {useDedupe} from '#/lib/hooks/useDedupe'
import {useHideBottomBarBorder} from '#/lib/hooks/useHideBottomBarBorder'
import {useMinimalShellFooterTransform} from '#/lib/hooks/useMinimalShellTransform'
import {useNavigationTabState} from '#/lib/hooks/useNavigationTabState'
import {clamp} from '#/lib/numbers'
import {getTabState, TabState} from '#/lib/routes/helpers'
import {type SharedNavTab, TAB_TO_NAV_ITEM} from '#/lib/routes/tab-to-nav-item'
import {emitSoftReset} from '#/state/events'
import {useHomeBadge} from '#/state/home-badge'
import {useSession} from '#/state/session'
import {useLoggedOutViewControls} from '#/state/shell/logged-out'
import {useShellLayout} from '#/state/shell/shell-layout'
import {useCloseAllActiveElements} from '#/state/util'
import {DotGrid2x3_Stroke2_Corner0_Rounded as SchematicsIcon} from '#/components/icons/DotGrid'
import {
  HomeOpen_Filled_Corner0_Rounded as HomeFilled,
  HomeOpen_Stoke2_Corner0_Rounded as Home,
} from '#/components/icons/HomeOpen'
import {
  MagnifyingGlass_Filled_Stroke2_Corner0_Rounded as MagnifyingGlassFilled,
  MagnifyingGlass_Stroke2_Corner0_Rounded as MagnifyingGlass,
} from '#/components/icons/MagnifyingGlass'
import {
  Person_Filled_Corner2_Rounded as PersonFilled,
  Person_Stroke2_Corner0_Rounded as Person,
} from '#/components/icons/Person'
import {Phone_Stroke2_Corner0_Rounded as PhoneIcon} from '#/components/icons/Phone'
import {
  Play_Filled_Corner2_Rounded as ReelsFilled,
  Play_Stroke2_Corner2_Rounded as Reels,
} from '#/components/icons/Play'
import {Logo} from '#/view/icons/Logo'
import {Logotype} from '#/view/icons/Logotype'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {useDialogControl} from '#/components/Dialog'
import {SwitchAccountDialog} from '#/components/dialogs/SwitchAccount'
import {useAnalytics} from '#/analytics'
import {useNavigationLayout} from '#/storage/hooks/ui-preferences'
import {styles} from './BottomBarStyles'

export function BottomBar({navigation}: BottomTabBarProps) {
  const {hasSession} = useSession()
  const t = useTheme()
  const {t: l} = useLingui()
  const ax = useAnalytics()
  const safeAreaInsets = useSafeAreaInsets()
  const {footerHeight} = useShellLayout()
  const {isAtHome, isAtSearch, isAtReels, isAtPhoneX, isAtSchematics, isAtMyProfile} =
    useNavigationTabState()
  const hasHomeBadge = useHomeBadge()
  const footerMinimalShellTransform = useMinimalShellFooterTransform()
  const {requestSwitchToAccount} = useLoggedOutViewControls()
  const closeAllActiveElements = useCloseAllActiveElements()
  const dedupe = useDedupe()
  const accountSwitchControl = useDialogControl()
  const haptics = useHaptics()
  const hideBorder = useHideBottomBarBorder()
  const [navigationLayout] = useNavigationLayout()

  const navigationLayoutStyle =
    navigationLayout === 'windows'
      ? {
          bottom: 8,
          left: 10,
          right: 10,
          borderRadius: 26,
          borderWidth: StyleSheet.hairlineWidth,
          overflow: 'hidden' as const,
        }
      : navigationLayout === 'deck'
        ? {
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            borderTopWidth: StyleSheet.hairlineWidth,
          }
        : navigationLayout === 'tabs'
          ? {paddingLeft: 0, paddingRight: 0}
          : undefined

  const showSignIn = useCallback(() => {
    closeAllActiveElements()
    requestSwitchToAccount({requestedAccount: 'none'})
  }, [requestSwitchToAccount, closeAllActiveElements])

  const showCreateAccount = useCallback(() => {
    closeAllActiveElements()
    requestSwitchToAccount({requestedAccount: 'new'})
    // setShowLoggedOut(true)
  }, [requestSwitchToAccount, closeAllActiveElements])

  const onPressTab = useCallback(
    (tab: SharedNavTab) => {
      ax.metric('nav:click', {
        item: TAB_TO_NAV_ITEM[tab],
        surface: 'bottomBar',
      })
      const state = navigation.getState()
      const tabState = getTabState(state, tab)
      if (tabState === TabState.InsideAtRoot) {
        emitSoftReset()
      } else if (tabState === TabState.Inside) {
        // find the correct navigator in which to pop-to-top
        const target = state.routes.find(route => route.name === `${tab}Tab`)
          ?.state?.key
        dedupe(() => {
          if (target) {
            // if we found it, trigger pop-to-top
            navigation.dispatch({
              ...StackActions.popToTop(),
              target,
            })
          } else {
            // fallback: reset navigation
            navigation.reset({
              index: 0,
              routes: [{name: `${tab}Tab`}],
            })
          }
        })
      } else {
        dedupe(() => navigation.navigate(`${tab}Tab`))
      }
    },
    [navigation, dedupe, ax],
  )
  const onPressHome = useCallback(() => onPressTab('Home'), [onPressTab])
  const onPressSearch = useCallback(() => onPressTab('Search'), [onPressTab])
  const onPressReels = useCallback(() => onPressTab('Reels'), [onPressTab])
  const onPressPhoneX = useCallback(() => onPressTab('PhoneX'), [onPressTab])
  const onPressSchematics = useCallback(
    () => onPressTab('Schematics'),
    [onPressTab],
  )
  const onPressProfile = useCallback(() => {
    onPressTab('MyProfile')
  }, [onPressTab])

  const onLongPressProfile = useCallback(() => {
    haptics.longPress()
    accountSwitchControl.open()
  }, [accountSwitchControl, haptics])

  return (
    <>
      <SwitchAccountDialog control={accountSwitchControl} />
      <Animated.View
        style={[
          styles.bottomBar,
          t.atoms.bg,
          hideBorder
            ? {borderColor: t.atoms.bg.backgroundColor}
            : t.atoms.border_contrast_low,
          {paddingBottom: clamp(safeAreaInsets.bottom, 15, 60)},
          navigationLayoutStyle,
          footerMinimalShellTransform,
        ]}
        onLayout={e => {
          footerHeight.set(e.nativeEvent.layout.height)
        }}>
        {hasSession ? (
          <>
            <Btn
              testID="bottomBarHomeBtn"
              label="الرئيسية"
              icon={Home} activeIcon={HomeFilled}
              active={isAtHome}
              hasNew={hasHomeBadge}
              onPress={onPressHome}
              accessibilityRole="tab"
              accessibilityLabel={l`Home`}
              accessibilityHint=""
            />
            <Btn
              testID="bottomBarSearchBtn"
              label="اكتشف"
              icon={MagnifyingGlass} activeIcon={MagnifyingGlassFilled}
              active={isAtSearch}
              onPress={onPressSearch}
              accessibilityRole="search"
              accessibilityLabel={l`Search`}
              accessibilityHint=""
            />
            <Btn
              testID="bottomBarReelsBtn"
              label="ريلز"
              icon={Reels} activeIcon={ReelsFilled}
              active={isAtReels}
              onPress={onPressReels}
              accessibilityRole="tab"
              accessibilityLabel={l`Reels`}
              accessibilityHint=""
            />
            <Btn
              testID="bottomBarPhoneXBtn"
              label="التوافقات"
              icon={PhoneIcon}
              active={isAtPhoneX}
              onPress={onPressPhoneX}
              accessibilityRole="tab"
              accessibilityLabel="التوافقات"
              accessibilityHint=""
            />
            <Btn
              testID="bottomBarSchematicsBtn"
              label="المخططات"
              icon={SchematicsIcon}
              active={isAtSchematics}
              onPress={onPressSchematics}
              accessibilityRole="tab"
              accessibilityLabel="المخططات"
              accessibilityHint=""
            />
            <Btn
              testID="bottomBarProfileBtn"
              label="حسابي"
              icon={Person} activeIcon={PersonFilled}
              active={isAtMyProfile}
              onPress={onPressProfile}
              onLongPress={onLongPressProfile}
              accessibilityRole="tab"
              accessibilityLabel={l`Profile`}
              accessibilityHint=""
            />
          </>
        ) : (
          <>
            <View
              style={{
                width: '100%',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 14,
                paddingBottom: 2,
                paddingLeft: 14,
                paddingRight: 6,
                gap: 8,
              }}>
              <View
                style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <Logo allowVariants={false} width={28} />
                <View style={{paddingTop: 4}}>
                  <Logotype width={80} fill={t.atoms.text.color} />
                </View>
              </View>

              <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
                <Button
                  onPress={showCreateAccount}
                  label={l`Create account`}
                  size="small"
                  color="primary">
                  <ButtonText>
                    <Trans>Create account</Trans>
                  </ButtonText>
                </Button>
                <Button
                  onPress={showSignIn}
                  label={l`Sign in`}
                  size="small"
                  color="secondary">
                  <ButtonText>
                    <Trans>Sign in</Trans>
                  </ButtonText>
                </Button>
              </View>
            </View>
          </>
        )}
      </Animated.View>
    </>
  )
}

interface BtnProps extends Pick<
  React.ComponentProps<typeof PressableScale>,
  | 'accessible'
  | 'accessibilityRole'
  | 'accessibilityHint'
  | 'accessibilityLabel'
> {
  testID?: string
  label: string
  icon?: React.ComponentType<{fill?: string; width?: number; height?: number}>
  activeIcon?: React.ComponentType<{fill?: string; width?: number; height?: number}>
  active?: boolean
  hasNew?: boolean
  onPress?: (event: GestureResponderEvent) => void
  onLongPress?: (event: GestureResponderEvent) => void
}

function Btn({
  testID,
  label,
  icon: Icon,
  activeIcon: ActiveIcon,
  active,
  hasNew,
  onPress,
  onLongPress,
  accessible,
  accessibilityHint,
  accessibilityLabel,
}: BtnProps) {
  const t = useTheme()

  return (
    <PressableScale
      testID={testID}
      style={[styles.ctrl, a.flex_1]}
      onPress={onPress}
      onLongPress={onLongPress}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      targetScale={0.9}
      accessibilityLargeContentTitle={accessibilityLabel}
      accessibilityShowsLargeContentViewer>
      {Icon ? (
        <View style={styles.tabIcon}>
          {(() => {
            const Glyph = active && ActiveIcon ? ActiveIcon : Icon
            return (
              <Glyph
                fill={active ? t.palette.primary_500 : t.atoms.text.color}
                width={22}
                height={22}
              />
            )
          })()}
        </View>
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.tabLabel,
          {
            color: active ? t.palette.primary_500 : t.atoms.text.color,
            fontWeight: active ? '800' : '600',
          },
        ]}>
        {label}
      </Text>
      {hasNew ? (
        <View
          style={[styles.hasNewBadge, {backgroundColor: t.palette.primary_500}]}
        />
      ) : null}
    </PressableScale>
  )
}
