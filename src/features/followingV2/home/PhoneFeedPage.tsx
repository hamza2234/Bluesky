import {useMemo} from 'react'
import {ActivityIndicator, FlatList, RefreshControl, View} from 'react-native'
import {useQueries} from '@tanstack/react-query'

import {useAppviewClient} from '#/state/session'
import {useSearchPostsV2Query} from '#/state/queries/search-posts-v2'
import {Post} from '#/view/com/post/Post'
import {Text} from '#/components/Typography'
import {app} from '#/lexicons'
import {useTheme} from '#/alf'

// الوسم الإجباري الذي يضيفه المحرّر لكل منشور.
const PRIMARY_TAG = 'هاتف'

// وسوم مخفية إضافية — لا تظهر للمستخدم، تُدمج منشوراتها في تبويب «هواتف».
const EXTRA_TAGS = [
  'هواتف',
  'موبايل',
  'مبايل',
  'جوال',
  'جوالات',
  'صيانة_الهواتف',
  'صيانة_موبايل',
  'صيانة_مبايل',
  'صيانة_الجوال',
  'اصلاح_الهواتف',
  'إصلاح_الهواتف',
  'اصلاح_موبايل',
  'تصليح_هواتف',
  'تصليح_موبايل',
  'شاشات_هواتف',
  'بطاريات_هواتف',
  'قطع_غيار_هواتف',
  'برمجة_هواتف',
  'phonerepair',
  'mobile_repair',
  'phone_repair',
]

export function PhoneFeedPage({isPageFocused}: {isPageFocused?: boolean}) {
  const client = useAppviewClient()
  const t = useTheme()
  const primary = useSearchPostsV2Query({
    query: `#${PRIMARY_TAG}`,
    sort: 'latest',
    enabled: isPageFocused !== false,
  })
  const extras = useQueries({
    queries: EXTRA_TAGS.map(tag => ({
      queryKey: ['phone-feed-tag', tag],
      queryFn: () =>
        client.call(app.bsky.feed.searchPostsV2, {
          query: `#${tag}`,
          limit: 25,
          sort: 'recent',
        }),
      staleTime: 60_000,
      enabled: isPageFocused !== false,
    })),
  })

  const posts = useMemo(() => {
    const seen = new Set<string>()
    const primaryPosts = primary.data?.pages.flatMap(p => p.posts) ?? []
    const extraPosts = extras.flatMap(r => r.data?.posts ?? [])
    const all = [...primaryPosts, ...extraPosts].filter(p => {
      if (seen.has(p.uri)) return false
      seen.add(p.uri)
      return true
    })
    all.sort((a, b) => (b.indexedAt || '').localeCompare(a.indexedAt || ''))
    return all
  }, [primary.data, extras])

  const loading = primary.isLoading && posts.length === 0

  return (
    <FlatList
      data={posts}
      keyExtractor={p => p.uri}
      renderItem={({item}) => <Post post={item} />}
      onEndReached={() => {
        if (primary.hasNextPage && !primary.isFetchingNextPage) {
          void primary.fetchNextPage()
        }
      }}
      onEndReachedThreshold={0.8}
      refreshControl={
        <RefreshControl
          refreshing={primary.isRefetching}
          onRefresh={() => {
            void primary.refetch()
            extras.forEach(r => void r.refetch())
          }}
        />
      }
      ListHeaderComponent={
        <View style={{paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4}}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: '800',
              color: t.atoms.text.color,
            }}>
            هواتف
          </Text>
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <View style={{padding: 40, alignItems: 'center'}}>
            <ActivityIndicator />
          </View>
        ) : (
          <View style={{padding: 40, alignItems: 'center'}}>
            <Text style={{color: t.atoms.text.color}}>
              لا توجد منشورات هواتف بعد
            </Text>
          </View>
        )
      }
      contentContainerStyle={{paddingBottom: 100}}
    />
  )
}
