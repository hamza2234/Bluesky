import {type Client} from '@atproto/lex'

import {BASE} from '#/features/phonex/api'
import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** مقاطع الهواتف والصيانة: هذا ما يعنيه تبويب الريلز في فون إكس. */
const AR_TAGS = [
  'صيانة',
  'صيانة_هواتف',
  'هواتف',
  'ايفون',
  'سامسونج',
  'شاومي',
  'اندرويد',
  'ريلمي',
  'اوبو',
  'هواوي',
  'ريفيو',
  'مراجعة',
  'مراجعة_هاتف',
  'تقنية',
  'تكنولوجيا',
]

const EN_TAGS = [
  'phone repair',
  'iphone repair',
  'smartphone repair',
  'phone review',
  'tech review',
]

const ALL_TAGS = [...AR_TAGS, ...EN_TAGS]

/** تُقرأ في كل تحديث: أحدث مقاطع الصيانة والهواتف تظهر دائمًا. */
const CORE_TAGS = ['صيانة', 'هواتف', 'ايفون']

/** عدد الوسوم الدوّارة في كل تحديث، فيتغيّر المحتوى عند السحب. */
const ROTATING_PER_REFRESH = 3

/** أقصى عدد جولات في الطلب الواحد لتعبئة الصفحة بمقاطع. */
const MAX_ROUNDS = 6

/** حدّ منشورات الحساب الواحد: مقطع واحد، فلا يحتكر حساب الريلز. */
const MAX_PER_AUTHOR = 1

/**
 * عمق النافذة الدوّارة: كل تحديث يبدأ من شريحة زمنية أقدم، فتعود مقاطع لم
 * تُعرض في التحديث السابق بدل تكرار نفس المقطع الأول.
 */
const DEPTH_STEP_MS = 3 * 24 * 60 * 60 * 1000
const DEPTH_STEPS = 5

/** خلاصة الفيديو الرسمية، احتياط أخير كي لا تظهر شاشة فارغة. */
const VIDEO_FEED_URI =
  'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/thevids'

/** عدّاد التحديث: كل سحب يبدأ من وسم دوّار مختلف. */
let refreshTurn = 0

type CursorEntry = {tag: string; cursor?: string}
type Cursor = {
  entries: CursorEntry[]
  next: number
  /** حدّ زمني نتراجع إليه عندما تنتهي كل الوسوم، فيبقى التمرير بلا نهاية. */
  until?: string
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
    return {
      entries,
      next: typeof parsed.next === 'number' ? parsed.next : 0,
      until: typeof parsed.until === 'string' ? parsed.until : undefined,
      turn: typeof parsed.turn === 'number' ? parsed.turn : 0,
    }
  } catch {
    return null
  }
}

function postTime(post: app.bsky.feed.defs.PostView): number {
  const rec = post.record as {createdAt?: string} | undefined
  const at = Date.parse(rec?.createdAt || '')
  if (Number.isFinite(at)) return at
  const indexed = Date.parse(post.indexedAt || '')
  return Number.isFinite(indexed) ? indexed : 0
}

function isReply(post: app.bsky.feed.defs.PostView): boolean {
  const rec = post.record as {reply?: unknown} | undefined
  return !!rec?.reply
}

/** هل يحمل المنشور مقطع فيديو جاهزًا للتشغيل في الريلز؟ */
export function hasVideo(post: app.bsky.feed.defs.PostView): boolean {
  const embed = post.embed as
    {$type?: string; media?: {$type?: string}} | undefined
  if (embed?.$type === 'app.bsky.embed.video#view') return true
  if (embed?.$type === 'app.bsky.embed.recordWithMedia#view') {
    return !!embed.media?.$type?.startsWith('app.bsky.embed.video')
  }
  return false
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

/** ترتيب مع حدّ لكل حساب: مقطع واحد لكل حساب، ويُرخّص إذا قلّ المحتوى. */
function diversify(
  posts: app.bsky.feed.defs.FeedViewPost[],
  cap: number,
): app.bsky.feed.defs.FeedViewPost[] {
  const perAuthor = new Map<string, number>()
  const out: app.bsky.feed.defs.FeedViewPost[] = []
  for (const item of posts) {
    const did = item.post.author.did
    const n = perAuthor.get(did) ?? 0
    if (n >= cap) continue
    perAuthor.set(did, n + 1)
    out.push(item)
  }
  return out
}

/**
 * تغذية الريلز: مقاطع الهواتف والصيانة فقط، الأحدث أولًا، وتستمر بلا نهاية.
 *
 * كل سحب يقرأ الوسوم الأساسية + نافذة دوّارة فيتغيّر المحتوى، ويُعرض مقطع
 * واحد لكل حساب كي لا يحتكر حساب واحد الريلز.
 */
export class ReelsFeedAPI implements FeedAPI {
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
    opts: {
      cursor?: string
      until?: string
      arabic?: boolean
      signal?: AbortSignal
    } = {},
  ) {
    return this.client.call(
      app.bsky.feed.searchPosts,
      {
        q: tag,
        limit,
        sort: 'latest',
        ...(opts.arabic ? {lang: 'ar'} : {}),
        ...(opts.cursor ? {cursor: opts.cursor} : {}),
        ...(opts.until ? {until: opts.until} : {}),
      },
      {signal: opts.signal},
    )
  }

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

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const data = await this.search('صيانة', 10, {arabic: true})
    const post = data.posts.find(p => hasVideo(p) && !isReply(p))
    if (!post) throw new Error('No reels')
    return {post}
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
    const state: Cursor = decoded ?? {
      entries: [...CORE_TAGS, ...rotatingTags(turn)].map(tag => ({tag})),
      next: CORE_TAGS.length + ROTATING_PER_REFRESH,
      turn,
    }

    // البحث لا يدعم فلترة الفيديو، فنطلب أكبر عدد ممكن ونسقط غير الفيديو عندنا.
    const searchLimit = Math.min(100, Math.max(limit * 3, 30))

    const collected: app.bsky.feed.defs.FeedViewPost[] = []
    let scannedOldest = Number.POSITIVE_INFINITY
    const push = (post: app.bsky.feed.defs.PostView) => {
      if (this.seen.has(post.uri) || isReply(post) || !hasVideo(post)) return
      this.seen.add(post.uri)
      collected.push({post})
    }

    if (!decoded) {
      // مقاطع صاحب الجهاز أولًا، ثم مقاطع بقية مستخدمي التطبيق.
      for (const post of await this.loadOwnPosts(signal)) push(post)
      for (const post of await this.loadCommunity(signal)) push(post)
    }

    let entries = state.entries
    let next = state.next
    let until =
      state.until ??
      (decoded
        ? undefined
        : new Date(
            Date.now() - (turn % DEPTH_STEPS) * DEPTH_STEP_MS,
          ).toISOString())

    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (collected.length >= limit * 2) break

      const results = await Promise.all(
        entries.map(async entry => {
          try {
            const res = await this.search(entry.tag, searchLimit, {
              cursor: entry.cursor,
              until: entry.cursor ? undefined : until,
              arabic: true,
              signal,
            })
            return {tag: entry.tag, posts: res.posts, cursor: res.cursor}
          } catch (err) {
            if (signal?.aborted) throw err
            return {tag: entry.tag, posts: [], cursor: undefined}
          }
        }),
      )

      for (const r of results) {
        for (const post of r.posts) {
          scannedOldest = Math.min(scannedOldest, postTime(post))
          push(post)
        }
      }

      const nextEntries: CursorEntry[] = []
      for (const r of results) {
        if (r.cursor) {
          nextEntries.push({tag: r.tag, cursor: r.cursor})
        } else if (next < ALL_TAGS.length) {
          nextEntries.push({tag: ALL_TAGS[next]})
          next += 1
        }
      }

      if (nextEntries.length) {
        entries = nextEntries
        continue
      }

      /*
       * انتهت كل الوسوم: نتراجع بالزمن إلى أقدم منشور قرأناه ونبدأ من جديد،
       * فتأتي مقاطع أقدم بدل أن تتوقف الخلاصة.
       */
      if (!Number.isFinite(scannedOldest)) break
      until = new Date(scannedOldest - 1000).toISOString()
      entries = [...CORE_TAGS, ...rotatingTags(turn + 1)].map(tag => ({tag}))
      next = CORE_TAGS.length + ROTATING_PER_REFRESH
    }

    if (!collected.length) {
      // لا مقاطع هواتف الآن: نبحث عن مقاطع مراجعات عربية، ثم إنجليزية.
      for (const tag of ['مراجعة', 'review']) {
        try {
          const res = await this.search(tag, 50, {signal})
          for (const post of res.posts) push(post)
        } catch (err) {
          if (signal?.aborted) throw err
        }
        if (collected.length) break
      }
    }

    if (!collected.length) {
      // احتياط أخير: خلاصة الفيديو الرسمية (مقاطع فقط، بلا منشورات نصية).
      try {
        const res = await this.client.call(
          app.bsky.feed.getFeed,
          {feed: VIDEO_FEED_URI, limit},
          {signal},
        )
        for (const item of res.feed) push(item.post)
      } catch (err) {
        if (signal?.aborted) throw err
      }
    }

    const sorted = collected.sort((a, b) => postTime(b.post) - postTime(a.post))
    // مقطع واحد لكل حساب؛ وإن قلّ المحتوى نسمح بمقطع ثانٍ كي لا تفرغ الصفحة.
    let feed = diversify(sorted, MAX_PER_AUTHOR)
    if (feed.length < Math.min(10, limit)) {
      feed = diversify(sorted, MAX_PER_AUTHOR + 1)
    }

    return {
      feed,
      cursor: encodeCursor({entries, next, until, turn}),
    }
  }
}
