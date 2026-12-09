import {type Client} from '@atproto/lex'

import {BASE} from '#/features/phonex/api'
import {app} from '#/lexicons'
import {getAppLanguageAsContentLanguage} from '#/state/preferences/languages'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** وسوم عربية: هواتف، صيانة، سوفت وير، قطع غيار. */
const AR_TAGS = [
  'هواتف',
  'هاتف',
  'جوال',
  'جوالات',
  'موبايل',
  'مبايل',
  'صيانة',
  'صيانة_هواتف',
  'صيانة_الهواتف',
  'صيانة_موبايل',
  'صيانة_جوال',
  'اصلاح_الهواتف',
  'إصلاح_الهواتف',
  'برمجة_هواتف',
  'برمجة_الجوال',
  'سوفت_وير',
  'سوفتوير',
  'فلاشة',
  'تحديث_اندرويد',
  'شاشة_هواتف',
  'بطارية_هواتف',
  'قطع_غيار',
  'هاردوير',
  'ايفون',
  'سامسونج',
  'شاومي',
  'ريلمي',
  'هواوي',
  'اوبو',
  'فيفو',
  'انفينكس',
  'تكنو',
]

/** وسوم إنجليزية تظهر بعد العربية. */
const EN_TAGS = [
  'phone repair',
  'smartphone',
  'firmware',
  'android update',
  'iphone repair',
  'screen replacement',
  'battery replacement',
  'custom rom',
]

const ALL_TAGS = [...AR_TAGS, ...EN_TAGS]

type Cursor = {tag: string; cursor?: string}

function encodeCursor(tag: string, cursor?: string): string {
  return JSON.stringify({tag, cursor} satisfies Cursor)
}

function decodeCursor(raw: string): Cursor | null {
  try {
    const parsed = JSON.parse(raw) as {tag?: unknown; cursor?: unknown}
    if (typeof parsed.tag !== 'string') return null
    return {
      tag: parsed.tag,
      cursor: typeof parsed.cursor === 'string' ? parsed.cursor : undefined,
    }
  } catch {
    return null
  }
}

function withRealTime(
  post: app.bsky.feed.defs.PostView,
): app.bsky.feed.defs.PostView {
  // searchPostsV2 sets indexedAt to the search-index time, which makes old
  // posts look freshly published. The record's createdAt is the real time.
  const rec = post.record as {createdAt?: string} | undefined
  if (rec?.createdAt) post.indexedAt = rec.createdAt as typeof post.indexedAt
  return post
}

/** التعليقات تبقى تحت منشوراتها ولا تظهر كمنشورات مستقلة في الخلاصة. */
function isReply(post: app.bsky.feed.defs.PostView): boolean {
  const rec = post.record as {reply?: unknown} | undefined
  return !!rec?.reply
}

function isArabic(post: app.bsky.feed.defs.PostView): boolean {
  const rec = post.record as {langs?: string[]} | undefined
  return !!rec?.langs?.some(l => l === 'ar' || l.startsWith('ar-'))
}

/**
 * تغذية «هواتف»: تجمع وسوم الصيانة والهواتف والسوفت وير، وتضع العربية قبل
 * الإنجليزية حين تكون لغة التطبيق عربية، وتضيف منشورات مستخدمي فون إكس من
 * خادمنا أولًا كي تظهر منشوراتهم الجديدة بسرعة.
 */
export class PhoneFeedAPI implements FeedAPI {
  client: Client
  private tagIndex = 0
  private rotation = -1
  private seen = new Set<string>()
  private community: app.bsky.feed.defs.PostView[] | null = null

  constructor({client}: {client: Client}) {
    this.client = client
  }

  private search(
    tag: string,
    limit: number,
    cursor?: string,
    signal?: AbortSignal,
  ) {
    return this.client.call(
      app.bsky.feed.searchPosts,
      {
        q: tag,
        limit,
        sort: 'latest',
        ...(cursor ? {cursor} : {}),
      },
      {signal},
    )
  }

  /**
   * منشورات مستخدمي التطبيق من خادم Story. تُقرأ مرة لكل تحميل، وإن تعذّر
   * الوصول إليها نكمل بالبحث وحده.
   */
  private async loadCommunity(signal?: AbortSignal) {
    if (this.community) return this.community
    try {
      const res = await fetch(`${BASE}/v1/community/feed?limit=40`, {signal})
      if (!res.ok) return (this.community = [])
      const data = (await res.json()) as {
        posts?: app.bsky.feed.defs.PostView[]
      }
      this.community = Array.isArray(data.posts) ? data.posts : []
    } catch {
      this.community = []
    }
    return this.community
  }

  /** كل سحب للتحديث يبدأ من وسم آخر، فتأتي منشورات مختلفة. */
  private startChain() {
    this.rotation += 1
    this.tagIndex = this.rotation % ALL_TAGS.length
    this.seen.clear()
  }

  private rank(feed: app.bsky.feed.defs.FeedViewPost[]) {
    if (getAppLanguageAsContentLanguage() !== 'ar') return feed
    // الفرز مستقر: العربية أولًا مع بقاء ترتيب الحداثة داخل كل مجموعة.
    return [...feed].sort(
      (a, b) => Number(isArabic(b.post)) - Number(isArabic(a.post)),
    )
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const data = await this.search(AR_TAGS[0], 1)
    const post = data.posts.find(p => !isReply(p))
    if (!post) throw new Error('No phone posts')
    return {post: withRealTime(post)}
  }

  async fetch({
    cursor,
    limit,
    signal,
  }: {
    cursor: string | undefined
    limit: number
    signal?: AbortSignal
  }): Promise<FeedAPIResponse> {
    const decoded = cursor ? decodeCursor(cursor) : null
    if (!cursor) {
      this.startChain()
    } else if (decoded) {
      const at = ALL_TAGS.indexOf(decoded.tag)
      if (at !== -1) this.tagIndex = at
    }

    const collected: app.bsky.feed.defs.FeedViewPost[] = []

    if (!cursor) {
      const community = await this.loadCommunity(signal)
      for (const post of community) {
        if (this.seen.has(post.uri) || isReply(post)) continue
        this.seen.add(post.uri)
        collected.push({post: withRealTime(post)})
      }
    }

    let innerCursor = decoded?.cursor
    let nextTagCursor: string | undefined
    let tag = ALL_TAGS[this.tagIndex] ?? AR_TAGS[0]

    // املأ الصفحة من الوسم الحالي، وانتقل للوسم التالي إن كان فارغًا.
    for (let hops = 0; hops < ALL_TAGS.length; hops++) {
      tag = ALL_TAGS[this.tagIndex] ?? AR_TAGS[0]
      const res = await this.search(tag, limit, innerCursor, signal)
      nextTagCursor = res.cursor
      for (const post of res.posts) {
        if (this.seen.has(post.uri) || isReply(post)) continue
        this.seen.add(post.uri)
        collected.push({post: withRealTime(post)})
      }
      if (collected.length > 0) break
      this.tagIndex = (this.tagIndex + 1) % ALL_TAGS.length
      innerCursor = undefined
    }

    const next = nextTagCursor
      ? encodeCursor(tag, nextTagCursor)
      : encodeCursor(ALL_TAGS[(this.tagIndex + 1) % ALL_TAGS.length])

    return {feed: this.rank(collected), cursor: next}
  }
}
