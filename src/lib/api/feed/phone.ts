import {type Client} from '@atproto/lex'

import {getAppLanguageAsContentLanguage} from '#/state/preferences/languages'
import {BASE} from '#/features/phonex/api'
import {app} from '#/lexicons'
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

/**
 * خلاصة «Arabic Technology» العامة: محتوى تقني عربي منسّق، تضيف أخبارًا
 * وجودة أعلى من نتائج الوسوم وحدها.
 */
const TECH_FEED_URI =
  'at://did:plc:rc2n2gqf7uf3vmklm4wzjhs5/app.bsky.feed.generator/aaajp7shq2phc'

/** عدد الوسوم المقروءة في أول صفحة. */
const FIRST_PAGE_TAGS = 4

/** لا تُعرض منشورات أقدم من هذا، إلا إذا كانت الصفحة ستصبح فارغة. */
const MAX_AGE_MS = 45 * 24 * 60 * 60 * 1000

type CursorEntry = {tag: string; cursor?: string}
type Cursor = {entries: CursorEntry[]; next: number}

function encodeCursor(entries: CursorEntry[], next: number): string {
  return JSON.stringify({entries, next} satisfies Cursor)
}

function decodeCursor(raw: string): Cursor | null {
  try {
    const parsed = JSON.parse(raw) as {entries?: unknown; next?: unknown}
    if (!Array.isArray(parsed.entries)) return null
    const entries: CursorEntry[] = []
    for (const item of parsed.entries) {
      if (!item || typeof item !== 'object') continue
      const {tag, cursor} = item as {tag?: unknown; cursor?: unknown}
      if (typeof tag !== 'string') continue
      entries.push({
        tag,
        cursor: typeof cursor === 'string' ? cursor : undefined,
      })
    }
    if (!entries.length) return null
    return {entries, next: typeof parsed.next === 'number' ? parsed.next : 0}
  } catch {
    return null
  }
}

function postTime(post: app.bsky.feed.defs.PostView): number {
  const rec = post.record as {createdAt?: string} | undefined
  const fromRecord = Date.parse(rec?.createdAt || '')
  if (Number.isFinite(fromRecord)) return fromRecord
  const indexed = Date.parse(post.indexedAt || '')
  return Number.isFinite(indexed) ? indexed : 0
}

function withRealTime(
  post: app.bsky.feed.defs.PostView,
): app.bsky.feed.defs.PostView {
  // searchPosts sets indexedAt to the search-index time, which makes old posts
  // look freshly published. The record's createdAt is the real time.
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
 * تغذية «هواتف»: منشورات مستخدمي فون إكس أولًا، ثم أحدث المنشورات من وسوم
 * الصيانة والهواتف، مع العربية قبل غيرها.
 *
 * الترتيب ثابت (الأحدث أولًا داخل كل طبقة) بدل تبديل الوسوم عند كل سحب، كي
 * لا يتبدّل ترتيب الخلاصة بين التحديثات، ويظهر كل منشور جديد في مكانه الصحيح.
 */
export class PhoneFeedAPI implements FeedAPI {
  client: Client
  private seen = new Set<string>()

  constructor({client}: {client: Client}) {
    this.client = client
  }

  private search(
    tag: string,
    limit: number,
    cursor?: string,
    until?: string,
    signal?: AbortSignal,
  ) {
    return this.client.call(
      app.bsky.feed.searchPosts,
      {
        q: tag,
        limit,
        sort: 'latest',
        ...(cursor ? {cursor} : {}),
        ...(until ? {until} : {}),
      },
      {signal},
    )
  }

  /**
   * منشورات مستخدمي التطبيق من خادم Story. تُقرأ من جديد مع كل سحب للتحديث
   * حتى تظهر منشوراتهم الجديدة في المقدمة.
   */
  private async loadCommunity(signal?: AbortSignal) {
    try {
      const res = await fetch(`${BASE}/v1/community/feed?fresh=1`, {
        signal,
        cache: 'no-store',
      })
      if (!res.ok) return []
      const data = (await res.json()) as {
        posts?: app.bsky.feed.defs.PostView[]
      }
      return Array.isArray(data.posts) ? data.posts : []
    } catch {
      return []
    }
  }

  /** منشورات خلاصة التقنية العربية العامة. */
  private async loadTechFeed(signal?: AbortSignal) {
    try {
      const res = await this.client.call(
        app.bsky.feed.getFeed,
        {feed: TECH_FEED_URI, limit: 30},
        {signal},
      )
      return res.feed.map(item => item.post)
    } catch {
      return []
    }
  }

  private startEntries(): CursorEntry[] {
    return ALL_TAGS.slice(0, FIRST_PAGE_TAGS).map(tag => ({tag}))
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
    const entries = decoded?.entries ?? this.startEntries()
    let next = decoded?.next ?? FIRST_PAGE_TAGS
    const cutoff = Date.now() - MAX_AGE_MS

    const community: app.bsky.feed.defs.FeedViewPost[] = []
    const fromTags: app.bsky.feed.defs.FeedViewPost[] = []
    const push = (post: app.bsky.feed.defs.PostView, isCommunity: boolean) => {
      if (this.seen.has(post.uri) || isReply(post)) return
      this.seen.add(post.uri)
      const item = {post: withRealTime(post)}
      if (isCommunity) community.push(item)
      else fromTags.push(item)
    }

    const curated: app.bsky.feed.defs.FeedViewPost[] = []
    if (!cursor) {
      // مستخدم واحد ينشر عدة منشورات متتالية يزحم مقدمة الخلاصة، فنحدّ كل
      // حساب بمنشورين في طبقة مستخدمي التطبيق.
      const perAuthor = new Map<string, number>()
      for (const post of await this.loadCommunity(signal)) {
        const n = perAuthor.get(post.author.did) ?? 0
        if (n >= 2) continue
        perAuthor.set(post.author.did, n + 1)
        push(post, true)
      }
      for (const post of await this.loadTechFeed(signal)) {
        if (this.seen.has(post.uri) || isReply(post)) continue
        this.seen.add(post.uri)
        curated.push({post: withRealTime(post)})
      }
    }

    // نقرأ الوسوم بالتوازي: صفحة واحدة تحمل محتوى عدة وسوم بدل وسم واحد.
    const runTag = async (entry: CursorEntry) => {
      try {
        const res = await this.search(
          entry.tag,
          limit,
          entry.cursor ?? undefined,
          undefined,
          signal,
        )
        return {tag: entry.tag, posts: res.posts, cursor: res.cursor}
      } catch (err) {
        if (signal?.aborted) throw err
        return {tag: entry.tag, posts: [], cursor: undefined}
      }
    }

    const results = await Promise.all(entries.map(runTag))
    for (const r of results) {
      for (const post of r.posts) push(post, false)
    }

    /*
     * وسم انتهى: نستبدله بالوسم التالي غير المستخدم بدل إنهاء الخلاصة، فيبقى
     * التمرير يعطي محتوى جديدًا حتى تنتهي كل الوسوم.
     */
    const nextEntries: CursorEntry[] = []
    for (const r of results) {
      // وسم لا يحمل أي منشور حديث: لا نكمل قراءته (قد يعود إلى 2022) وننتقل
      // إلى الوسم التالي بدلًا منه.
      const hasRecent = r.posts.some(post => postTime(post) >= cutoff)
      if (r.cursor && hasRecent) {
        nextEntries.push({tag: r.tag, cursor: r.cursor})
      } else if (next < ALL_TAGS.length) {
        nextEntries.push({tag: ALL_TAGS[next]})
        next += 1
      }
    }

    const newestFirst = (
      a: app.bsky.feed.defs.FeedViewPost,
      b: app.bsky.feed.defs.FeedViewPost,
    ) => postTime(b.post) - postTime(a.post)

    const tagPosts = fromTags
      .filter(item => postTime(item.post) >= cutoff)
      .sort(newestFirst)

    let feed: app.bsky.feed.defs.FeedViewPost[]
    if (getAppLanguageAsContentLanguage() === 'ar') {
      // مستخدمو التطبيق أولًا، ثم العربية، ثم بقية اللغات؛ الأحدث أولًا داخل كل طبقة.
      const arabic = tagPosts.filter(item => isArabic(item.post))
      const others = tagPosts.filter(item => !isArabic(item.post))
      feed = [
        ...community.sort(newestFirst),
        ...curated.sort(newestFirst),
        ...arabic,
        ...others,
      ]
    } else {
      feed = [
        ...community.sort(newestFirst),
        ...curated.sort(newestFirst),
        ...tagPosts,
      ]
    }

    if (!feed.length && cursor) {
      // صفحة فارغة تمامًا: نطلب الصفحة التالية بدل إظهار رسالة النهاية.
      return this.fetch({
        cursor: encodeCursor(nextEntries, next),
        limit,
        signal,
      })
    }

    return {
      feed,
      cursor: nextEntries.length ? encodeCursor(nextEntries, next) : undefined,
    }
  }
}
