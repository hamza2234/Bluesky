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

/**
 * الوسوم الأساسية تُقرأ في كل تحديث، فتظهر أحدث منشورات الهواتف دائمًا مهما
 * دارت بقية الوسوم.
 */
const CORE_TAGS = ['هواتف', 'صيانة', 'جوال']

/** عدد الوسوم الدوّارة في كل تحديث. */
const ROTATING_PER_REFRESH = 4

/** عدد المنشورات المقروءة من كل وسم. */
const TAG_LIMIT = 30

/** لا تُعرض منشورات أقدم من هذا، إلا إذا كانت الصفحة ستصبح فارغة. */
const MAX_AGE_MS = 120 * 24 * 60 * 60 * 1000

/** حدّ منشورات الحساب الواحد داخل طبقة الوسوم، كي لا يحتكر حساب الخلاصة. */
const MAX_PER_AUTHOR = 3

/** حدّ منشورات الحساب الواحد داخل طبقة مستخدمي التطبيق. */
const MAX_COMMUNITY_PER_AUTHOR = 3

/** منشورات صاحب الجهاز نفسه لها حدّ أعلى، فتظهر منشوراته كلها في المقدمة. */
const MAX_OWN_PER_AUTHOR = 6

/**
 * عمق النافذة الدوّارة: كل تحديث يقرأ شريحة زمنية أقدم بمقدار خطوة، فتأتي
 * منشورات لم تُعرض في التحديث السابق. الوسوم الأساسية تبقى على الأحدث دائمًا.
 */
const DEPTH_STEP_MS = 24 * 60 * 60 * 1000
const DEPTH_STEPS = 10

/**
 * عدّاد التحديث: كل سحب يبدأ من وسم دوّار مختلف، فتتغيّر المنشورات فعليًا
 * حتى لو لم ينشر أحد شيئًا جديدًا.
 */
let refreshTurn = 0

type CursorEntry = {tag: string; cursor?: string}
type Cursor = {
  entries: CursorEntry[]
  next: number
  turn: number
}

function encodeCursor(state: Cursor): string {
  return JSON.stringify(state)
}

function decodeCursor(raw: string): Cursor | null {
  try {
    const parsed = JSON.parse(raw) as Partial<Cursor>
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
    return {
      entries,
      next: typeof parsed.next === 'number' ? parsed.next : 0,
      turn: typeof parsed.turn === 'number' ? parsed.turn : 0,
    }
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

/** نافذة الوسوم الدوّارة لهذا التحديث. */
function rotatingTags(turn: number): string[] {
  const pool = ALL_TAGS.filter(tag => !CORE_TAGS.includes(tag))
  const start = (turn * ROTATING_PER_REFRESH) % pool.length
  const out: string[] = []
  for (let i = 0; i < ROTATING_PER_REFRESH; i++) {
    out.push(pool[(start + i) % pool.length])
  }
  return out
}

/**
 * تغذية «هواتف»: منشورات مستخدمي فون إكس أولًا، ثم أحدث المنشورات من وسوم
 * الصيانة والهواتف، مع العربية قبل غيرها.
 *
 * كل سحب للتحديث يقرأ الوسوم الأساسية (أحدث المنشورات دائمًا) + نافذة وسوم
 * دوّارة، فيتغيّر المحتوى المرئي بين التحديثات ويبقى الترتيب زمنيًا.
 */
export class PhoneFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private seen = new Set<string>()

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
  }

  private search(
    tag: string,
    limit: number,
    opts: {cursor?: string; until?: string; signal?: AbortSignal} = {},
  ) {
    return this.client.call(
      app.bsky.feed.searchPosts,
      {
        q: tag,
        limit,
        sort: 'latest',
        ...(opts.cursor ? {cursor: opts.cursor} : {}),
        ...(opts.until ? {until: opts.until} : {}),
      },
      {signal: opts.signal},
    )
  }

  /**
   * منشورات مستخدمي التطبيق من خادم Story. تُقرأ من جديد مع كل سحب للتحديث
   * حتى تظهر منشوراتهم الجديدة في المقدمة.
   */
  private async loadCommunity(signal?: AbortSignal) {
    try {
      const q = this.viewerDid
        ? `?fresh=1&did=${encodeURIComponent(this.viewerDid)}`
        : '?fresh=1'
      const res = await fetch(`${BASE}/v1/community/feed${q}`, {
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

  /**
   * منشورات صاحب الجهاز نفسه: تظهر أولًا فورًا بعد النشر، حتى قبل أن
   * يسجّلها خادم Story في قاعدة مستخدميه.
   */
  private async loadOwnPosts(signal?: AbortSignal) {
    if (!this.viewerDid) return []
    try {
      const res = await this.client.call(
        app.bsky.feed.getAuthorFeed,
        {
          actor: this.viewerDid,
          limit: 20,
          filter: 'posts_no_replies',
        } as never,
        {signal},
      )
      return (res.feed ?? []).map(item => item.post)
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
    // سحب للتحديث: نبدأ بقائمة نظيفة كي لا يُسقط `seen` المحتوى الجديد.
    if (!decoded) this.seen.clear()
    const turn = decoded?.turn ?? refreshTurn++
    const entries: CursorEntry[] =
      decoded?.entries ??
      [...CORE_TAGS, ...rotatingTags(turn)].map(tag => ({tag}))
    let next = decoded?.next ?? entries.length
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
    if (!decoded) {
      const perAuthor = new Map<string, number>()
      const communityPosts = [
        ...(await this.loadOwnPosts(signal)),
        ...(await this.loadCommunity(signal)),
      ]
      for (const post of communityPosts) {
        const n = perAuthor.get(post.author.did) ?? 0
        const cap =
          post.author.did === this.viewerDid
            ? MAX_OWN_PER_AUTHOR
            : MAX_COMMUNITY_PER_AUTHOR
        if (n >= cap) continue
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
    const runTag = async (entry: CursorEntry, until?: string) => {
      try {
        const res = await this.search(entry.tag, TAG_LIMIT, {
          cursor: entry.cursor,
          until: entry.cursor ? undefined : until,
          signal,
        })
        return {tag: entry.tag, posts: res.posts, cursor: res.cursor}
      } catch (err) {
        if (signal?.aborted) throw err
        return {tag: entry.tag, posts: [], cursor: undefined}
      }
    }

    // الشريحة الزمنية الدوّارة تُطبَّق على الوسوم الدوّارة فقط، لا الأساسية.
    const depthUntil = new Date(
      Date.now() - (turn % DEPTH_STEPS) * DEPTH_STEP_MS,
    ).toISOString()
    const results = await Promise.all(
      entries.map(entry =>
        CORE_TAGS.includes(entry.tag) && !entry.cursor
          ? runTag(entry)
          : runTag(entry, depthUntil),
      ),
    )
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
      // نُكمل الوسم ما دام يعطي منشورات داخل نافذة أوسع (180 يومًا)، كي لا
      // تنقطع الخلاصة عند الصفحة الثانية بسبب حدّ 120 يومًا.
      const hasRecent = r.posts.some(
        post => postTime(post) >= cutoff - 60 * 24 * 60 * 60 * 1000,
      )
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

    // حدّ لكل حساب كي لا يحتكر مستخدم واحد الخلاصة.
    const perAuthor = new Map<string, number>()
    const tagPosts = fromTags
      .filter(item => postTime(item.post) >= cutoff)
      .sort(newestFirst)
      .filter(item => {
        const did = item.post.author.did
        const n = perAuthor.get(did) ?? 0
        if (n >= MAX_PER_AUTHOR) return false
        perAuthor.set(did, n + 1)
        return true
      })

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

    if (!feed.length && decoded) {
      // صفحة فارغة تمامًا: نطلب الصفحة التالية بدل إظهار رسالة النهاية.
      return this.fetch({
        cursor: encodeCursor({entries: nextEntries, next, turn}),
        limit,
        signal,
      })
    }

    return {
      feed,
      cursor: nextEntries.length
        ? encodeCursor({entries: nextEntries, next, turn})
        : undefined,
    }
  }
}
