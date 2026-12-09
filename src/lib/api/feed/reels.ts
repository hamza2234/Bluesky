import {type Client} from '@atproto/lex'

import {BASE} from '#/features/phonex/api'
import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** وسوم عربية للمقاطع: ريلز، فيديو، مقاطع قصيرة، ثم وسوم الهواتف. */
const AR_TAGS = [
  'ريلز',
  'ريلزات',
  'فيديو',
  'مقاطع',
  'مقطع',
  'شورتس',
  'فيديو_قصير',
  'مقاطع_قصيرة',
  'هواتف',
  'صيانة_هواتف',
  'مراجعة_هاتف',
  'ايفون',
  'سامسونج',
  'شاومي',
  'اندرويد',
  'تكنولوجيا',
  'تقنية',
]

const EN_TAGS = [
  'reels',
  'video',
  'shorts',
  'phone repair',
  'smartphone',
  'tech',
]

const ALL_TAGS = [...AR_TAGS, ...EN_TAGS]

/** وسوم بلا فلتر لغة، تُستخدم فقط عندما لا يوجد مقطع عربي إطلاقًا. */
const FALLBACK_TAGS = ['reels', 'video', 'shorts']

/** خلاصة الفيديو الرسمية. تعمل داخل التطبيق (يلزم تسجيل دخول). */
const VIDEO_FEED_URI =
  'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/thevids'

/** عدد الوسوم التي تُقرأ معًا في الجولة الواحدة. */
const TAGS_PER_ROUND = 3

/** أقصى عدد جولات في الطلب الواحد لتعبئة الصفحة بمقاطع. */
const MAX_ROUNDS = 5

type CursorEntry = {tag: string; cursor?: string}
type Cursor = {
  entries: CursorEntry[]
  next: number
  /** حدّ زمني نتراجع إليه عندما تنتهي كل الوسوم، فيبقى التمرير بلا نهاية. */
  until?: string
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

/**
 * تغذية الريلز: مقاطع عربية فقط، الأحدث أولًا، وتستمر بلا نهاية.
 *
 * تبدأ بمنشورات مستخدمي التطبيق ثم وسوم المقاطع العربية. عندما تنتهي كل
 * الوسوم نتراجع بالزمن (until) بدل إظهار «انتهت المقاطع»، فلا تتوقف الريلز.
 * وإن لم يبقَ شيء إطلاقًا نبحث عالميًا عن مقاطع كي لا تظهر شاشة فارغة.
 */
export class ReelsFeedAPI implements FeedAPI {
  client: Client
  private seen = new Set<string>()

  constructor({client}: {client: Client}) {
    this.client = client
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

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const data = await this.search(AR_TAGS[0], 10, {arabic: true})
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
    const state: Cursor = (cursor && decodeCursor(cursor)) || {
      entries: ALL_TAGS.slice(0, TAGS_PER_ROUND).map(tag => ({tag})),
      next: TAGS_PER_ROUND,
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

    if (!cursor) {
      for (const post of await this.loadCommunity(signal)) push(post)
    }

    let entries = state.entries
    let next = state.next
    let until = state.until

    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (collected.length >= limit) break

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
      entries = ALL_TAGS.slice(0, TAGS_PER_ROUND).map(tag => ({tag}))
      next = TAGS_PER_ROUND
    }

    if (!collected.length) {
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

    if (!collected.length) {
      // لا مقاطع عربية الآن: بحث عالمي عن أي مقطع كي لا تظهر شاشة فارغة.
      const results = await Promise.all(
        FALLBACK_TAGS.map(async tag => {
          try {
            const res = await this.search(tag, 50, {signal})
            return res.posts
          } catch (err) {
            if (signal?.aborted) throw err
            return []
          }
        }),
      )
      for (const posts of results) for (const post of posts) push(post)
    }

    return {
      feed: collected,
      cursor: encodeCursor({entries, next, until}),
    }
  }
}
