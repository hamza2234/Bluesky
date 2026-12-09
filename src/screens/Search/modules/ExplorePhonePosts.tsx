import {useMemo} from 'react'
import {View} from 'react-native'

import {useSearchPostsV2Query} from '#/state/queries/search-posts-v2'
import {Post} from '#/view/com/post/Post'
import {Text} from '#/components/Typography'
import {useTheme} from '#/alf'

// الوسوم مخفية عن المستخدم — تُجلب منشوراتها فقط وتُدمج بلا تكرار.
const PHONE_TAGS = [
  'هاتف',
  'موبايل',
  'مبايل',
  'صيانة_الهواتف',
  'صيانة_موبايل',
  'صيانة_مبايل',
  'اصلاح_الهواتف',
  'إصلاح_الهواتف',
]

/**
 * وحدة «صيانة الهواتف» داخل اكتشف.
 */
export function ExplorePhonePosts() {
  const t = useTheme()
  const q1 = useSearchPostsV2Query({query: `#${PHONE_TAGS[0]}`, sort: 'latest', languages: ['ar']})
  const q2 = useSearchPostsV2Query({query: `#${PHONE_TAGS[1]}`, sort: 'latest', languages: ['ar']})
  const q3 = useSearchPostsV2Query({query: `#${PHONE_TAGS[2]}`, sort: 'latest', languages: ['ar']})
  const q4 = useSearchPostsV2Query({query: `#${PHONE_TAGS[3]}`, sort: 'latest', languages: ['ar']})
  const q5 = useSearchPostsV2Query({query: `#${PHONE_TAGS[4]}`, sort: 'latest', languages: ['ar']})
  const q6 = useSearchPostsV2Query({query: `#${PHONE_TAGS[5]}`, sort: 'latest', languages: ['ar']})
  const q7 = useSearchPostsV2Query({query: `#${PHONE_TAGS[6]}`, sort: 'latest', languages: ['ar']})
  const q8 = useSearchPostsV2Query({query: `#${PHONE_TAGS[7]}`, sort: 'latest', languages: ['ar']})

  const posts = useMemo(() => {
    const seen = new Set<string>()
    const all = [q1, q2, q3, q4, q5, q6, q7, q8]
      .flatMap(q => q.data?.pages.flatMap(p => p.posts) ?? [])
      .filter(p => {
        if (seen.has(p.uri)) return false
        seen.add(p.uri)
        return true
      })
    for (const p of all) {
      const rec = p.record as {createdAt?: string} | undefined
      if (rec?.createdAt) p.indexedAt = rec.createdAt as typeof p.indexedAt
    }
    all.sort((a, b) => (b.indexedAt || '').localeCompare(a.indexedAt || ''))
    return all.slice(0, 6)
  }, [
    q1.data,
    q2.data,
    q3.data,
    q4.data,
    q5.data,
    q6.data,
    q7.data,
    q8.data,
  ])

  if (posts.length === 0) return null

  return (
    <View style={{paddingHorizontal: 16, paddingBottom: 16}}>
      <Text
        style={{
          fontSize: 18,
          fontWeight: '800',
          marginBottom: 8,
          color: t.atoms.text.color,
        }}>
        صيانة الهواتف
      </Text>
      {posts.map(p => (
        <Post key={p.uri} post={p} />
      ))}
    </View>
  )
}
