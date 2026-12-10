import {useEffect} from 'react'
import {ActivityIndicator, StyleSheet} from 'react-native'
import {RichText} from '@bsky/sdk/richtext'

import {useOTAUpdates} from '#/lib/hooks/useOTAUpdates'
import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useRequestNotificationsPermission} from '#/lib/notifications/notifications'
import {
  type HomeTabNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {type FeedSourceInfo} from '#/state/queries/feed'
import {type FeedDescriptor} from '#/state/queries/post-feed'
import {usePreferencesQuery} from '#/state/queries/preferences'
import {useSession} from '#/state/session'
import {useLoggedOutViewControls} from '#/state/shell/logged-out'
import {FeedPage} from '#/view/com/feeds/FeedPage'
import {CustomFeedEmptyState} from '#/view/com/posts/CustomFeedEmptyState'
import {HomeHeaderModeProvider} from '#/view/com/util/MainScrollProvider'
import * as Layout from '#/components/Layout'
import {IS_NATIVE, IS_WEB} from '#/env'
import {SupportFab} from '#/features/phonex/SupportFab'

/** الخلاصة الوحيدة في الرئيسية: «فور يو» (اكتشاف + منشورات مستخدمي التطبيق). */
export const FOR_YOU_DESCRIPTOR = 'phonex|foryou' as unknown as FeedDescriptor

const FOR_YOU_INFO: FeedSourceInfo = {
  type: 'feed',
  uri: FOR_YOU_DESCRIPTOR,
  feedDescriptor: FOR_YOU_DESCRIPTOR,
  route: {href: '#', name: 'Home', params: {}},
  cid: '',
  avatar: undefined,
  displayName: 'فور يو',
  description: new RichText({text: ''}),
  creatorDid: '',
  creatorHandle: '',
  likeCount: undefined,
  likeUri: undefined,
  contentMode: undefined,
}

type Props = NativeStackScreenProps<HomeTabNavigatorParams, 'Home' | 'Start'>

export function HomeScreen(props: Props) {
  const {setShowLoggedOut} = useLoggedOutViewControls()
  const {data: preferences} = usePreferencesQuery()
  const {currentAccount} = useSession()

  useEffect(() => {
    if (IS_WEB && !currentAccount) {
      const getParams = new URLSearchParams(window.location.search)
      const splash = getParams.get('splash')
      if (splash === 'true') {
        setShowLoggedOut(true)
        return
      }
    }

    const params = props.route.params
    if (
      currentAccount &&
      props.route.name === 'Start' &&
      params?.name &&
      params?.rkey
    ) {
      props.navigation.navigate('StarterPack', {
        rkey: params.rkey,
        name: params.name,
      })
    }
  }, [
    currentAccount,
    props.navigation,
    props.route.name,
    props.route.params,
    setShowLoggedOut,
  ])

  if (!preferences) {
    return (
      <Layout.Screen>
        <Layout.Center style={styles.loading}>
          <ActivityIndicator size="large" />
        </Layout.Center>
      </Layout.Screen>
    )
  }

  return (
    <Layout.Screen testID="HomeScreen" noInsetTop={IS_NATIVE}>
      <HomeHeaderModeProvider>
        <ForYouScreen />
      </HomeHeaderModeProvider>
      <SupportFab />
    </Layout.Screen>
  )
}

function ForYouScreen() {
  const requestNotificationsPermission = useRequestNotificationsPermission()

  useSetTitle(undefined)
  useOTAUpdates()

  useEffect(() => {
    void requestNotificationsPermission('Home')
  }, [requestNotificationsPermission])

  const renderEmptyState = () => <CustomFeedEmptyState />

  return (
    <FeedPage
      key="forYouFeedPage"
      testID="forYouFeedPage"
      isPageFocused
      isPageAdjacent={false}
      feed={FOR_YOU_DESCRIPTOR}
      feedInfo={FOR_YOU_INFO}
      renderEmptyState={renderEmptyState}
    />
  )
}

const styles = StyleSheet.create({
  loading: {
    height: '100%',
    alignContent: 'center',
    justifyContent: 'center',
    paddingBottom: 100,
  },
})
