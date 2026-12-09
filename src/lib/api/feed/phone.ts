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
 * عدد الوسوم التي تُقرأ في الصفحة الأولى: 4 × limit منشورًا في السحبة.
 */
const FIRST_PAGE_TAGS = 4

/**
 * موضع البدء مشترك بين كل النسخ: الاستعلام يعيد إنشاء PhoneFeedAPI في كل
 * تحديث، فلو كان العدّاد داخل النسخة لعاد كل سحب إلى نفس الوسوم نفسها.
 */
let rotationCursor = 0

type CursorEntry = {tag: string; cursor?: string}
type Cursor = {entries: CursorEntry[]}

function encodeCursor(entries: CursorEntry[]): string {
  return JSON.stringify({entries} satisfies Cursor)
}

function decodeCursor(raw: string): Cursor | null {
  try {
    const parsed = JSON.parse(raw) as {entries?: unknown}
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
    return entries.length ? {entries} : null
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
  private seen = new Set<string>()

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
   * منشورات مستخدمي التطبيق من خادم Story. تُقرأ من جديد مع كل سحب للتحديث
   * حتى تظهر منشوراتهم الجديدة، وتُخزَّن داخل الصفحات اللاحقة فقط.
   */
  private async loadCommunity(signal?: AbortSignal, fresh = false) {
    const url = `${BASE}/v1/community/feed${fresh ? '?fresh=1' : ''}`
    try {
      const res = await fetch(url, {signal, cache: 'no-store'})
      if (!res.ok) return []
      const data = (await res.json()) as {
        posts?: app.bsky.feed.defs.PostView[]
      }
      return Array.isArray(data.posts) ? data.posts : []
    } catch {
      return []
    }
  }

  /** كل سحب للتحديث يبدأ من مجموعة وسوم أخرى، فتأتي منشورات مختلفة. */
  private startChain(): CursorEntry[] {
    rotationCursor = (rotationCursor + FIRST_PAGE_TAGS) % ALL_TAGS.length
    this.seen.clear()
    const entries: CursorEntry[] = []
    for (let i = 0; i < FIRST_PAGE_TAGS; i++) {
      entries.push({tag: ALL_TAGS[(rotationCursor + i) % ALL_TAGS.length]})
    }
    return entries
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
    let entries: CursorEntry[] = decoded?.entries ?? this.startChain()

    const collected: app.bsky.feed.defs.FeedViewPost[] = []
    const push = (post: app.bsky.feed.defs.PostView) => {
      if (this.seen.has(post.uri) || isReply(post)) return
      this.seen.add(post.uri)
      collected.push({post: withRealTime(post)})
    }

    if (!cursor) {
      const community = await this.loadCommunity(signal, true)
      for (const post of community) push(post)
    }

    // نقرأ الوسوم بالتوازي: صفحة واحدة تحمل محتوى عدة وسوم بدل وسم واحد.
    const runTag = async (entry: CursorEntry) => {
      try {
        const res = await this.search(entry.tag, limit, entry.cursor, signal)
        return {tag: entry.tag, posts: res.posts, cursor: res.cursor}
      } catch (err) {
        if (signal?.aborted) throw err
        return {tag: entry.tag, posts: [], cursor: undefined}
      }
    }

    let results = await Promise.all(entries.map(runTag))
    for (const r of results) for (const post of r.posts) push(post)

    // دفعة فارغة تمامًا: ننتقل لمجموعة الوسوم التالية بدل إنهاء الخلاصة.
    if (collected.length === 0) {
      entries = this.startChain()
      results = await Promise.all(entries.map(runTag))
      for (const r of results) for (const post of r.posts) push(post)
    }

    const nextEntries = results
      .filter(r => !!r.cursor)
      .map(r => ({tag: r.tag, cursor: r.cursor}))

    return {
      feed: this.rank(collected),
      cursor: nextEntries.length ? encodeCursor(nextEntries) : undefined,
    }
  }
}
