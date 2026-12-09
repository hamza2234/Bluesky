import {useMemo} from 'react'
import {View} from 'react-native'

import {useSearchPostsV2Query} from '#/state/queries/search-posts-v2'
import {Post} from '#/view/com/post/Post'
import {useTheme} from '#/alf'
import {Text} from '#/components/Typography'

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
  'قطع_غيار',
  'برمجة_هواتف',
  'شاشة_هاتف',
  'بطارية_هاتف',
]

const PICK_COUNT = 4

/*
 * الوسوم كانت ثابتة فتظهر نفس المنشورات في كل مرة. نبدأ من موضع عشوائي عند
 * تشغيل التطبيق، ونتقدّم عند كل سحب للتحديث.
 */
const LAUNCH_OFFSET = Math.floor(Math.random() * PHONE_TAGS.length)

function pickTags(round: number): string[] {
  const n = PHONE_TAGS.length
  const start = (LAUNCH_OFFSET + round * PICK_COUNT) % n
  return Array.from(
    {length: PICK_COUNT},
    (_, i) => PHONE_TAGS[(start + i * 3) % n],
  )
}

function postTime(post: {indexedAt?: string; record?: unknown}): string {
  const rec = post.record as {createdAt?: string} | undefined
  return rec?.createdAt || post.indexedAt || ''
}

/**
 * وحدة «صيانة الهواتف» داخل اكتشف.
 *
 * `refreshToken` يتغيّر مع كل سحب للتحديث فيتبدّل اختيار الوسوم وتُجلب منشورات
 * جديدة، بدل أن تبقى القائمة كما هي.
 */
export function ExplorePhonePosts({refreshToken = 0}: {refreshToken?: number}) {
  const t = useTheme()
  const tags = useMemo(() => pickTags(refreshToken), [refreshToken])

  const q0 = useSearchPostsV2Query({
    query: `#${tags[0]}`,
    sort: 'latest',
    languages: ['ar'],
  })
  const q1 = useSearchPostsV2Query({
    query: `#${tags[1]}`,
    sort: 'latest',
    languages: ['ar'],
  })
  const q2 = useSearchPostsV2Query({
    query: `#${tags[2]}`,
    sort: 'latest',
    languages: ['ar'],
  })
  const q3 = useSearchPostsV2Query({
    query: `#${tags[3]}`,
    sort: 'latest',
    languages: ['ar'],
  })

  const posts = useMemo(() => {
    const seen = new Set<string>()
    const all = [q0, q1, q2, q3]
      .flatMap(q => q.data?.pages.flatMap(p => p.posts) ?? [])
      .filter(p => {
        if (seen.has(p.uri)) return false
        // الردود لا تظهر كمنشورات، مكانها شاشة التعليقات.
        if ((p.record as {reply?: unknown} | undefined)?.reply) return false
        seen.add(p.uri)
        return true
      })
    all.sort((a, b) => postTime(b).localeCompare(postTime(a)))
    return all.slice(0, 8)
  }, [q0.data, q1.data, q2.data, q3.data])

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
