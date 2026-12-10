import {type AtUriString, type Client} from '@atproto/lex'

import {PROD_DEFAULT_FEED} from '#/lib/constants'
import {
  capPerAuthor,
  getPool,
  nextTurn,
  type PostView,
  rotate,
} from '#/features/phonex/app-feed'
import {type app} from '#/lexicons'
import {CustomFeedAPI} from './custom'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** حدّ مقاطع الحساب في الصفحة؛ الزائد يُؤجَّل ولا يُحذف. */
const PER_AUTHOR = 2

/** مقاطع صاحب الجهاز تظهر أكثر. */
const OWN_PER_AUTHOR = 10

/** بادئة مؤشر «فور يو» الداخلي. */
const INNER = 'd:'

/** أقصى عدد صفحات تُجلب في الطلب الواحد بحثًا عن مقاطع. */
const MAX_PAGES = 5

/** هل يحمل المنشور مقطع فيديو جاهزًا للتشغيل في الريلز؟ */
export function hasVideo(post: PostView): boolean {
  const embed = post.embed as
    {$type?: string; media?: {$type?: string}} | undefined
  if (embed?.$type === 'app.bsky.embed.video#view') return true
  if (embed?.$type === 'app.bsky.embed.recordWithMedia#view') {
    return !!embed.media?.$type?.startsWith('app.bsky.embed.video')
  }
  return false
}

/**
 * الريلز: مقاطع مستخدمي التطبيق أولًا (الأحدث، مع دورة تبدأ من موضع مختلف)،
 * ثم بقية مقاطع «فور يو» بنفس ترتيبه. عند نهاية «فور يو» يُعاد الجلب من
 * بدايته، فلا تصل الريلز إلى «انتهت المقاطع» أبدًا.
 */
export class ReelsFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private inner: CustomFeedAPI
  private turn = nextTurn()
  private order: PostView[] | null = null
  private pos = 0
  private seen = new Set<string>()
  private innerCursor: string | undefined
  private buffer: app.bsky.feed.defs.FeedViewPost[] = []
  private cycles = 0

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
    this.inner = new CustomFeedAPI({
      client,
      feedParams: {feed: PROD_DEFAULT_FEED('whats-hot') as AtUriString},
    })
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const pool = await getPool(this.client, this.viewerDid)
    const post = pool.find(p => hasVideo(p))
    if (post) return {post}
    const first = await this.inner.fetch({cursor: undefined, limit: 30})
    const video = first.feed.find(item => hasVideo(item.post))
    if (!video) throw new Error('No reels')
    return video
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
    if (cursor?.startsWith(INNER)) {
      this.innerCursor = cursor.slice(INNER.length) || undefined
    }

    if (!this.order) {
      const pool = await getPool(this.client, this.viewerDid, {
        fresh: !cursor,
        signal,
      })
      const videos = pool.filter(p => hasVideo(p))
      const offset = this.turn * Math.max(1, Math.floor(limit / 2))
      this.order = capPerAuthor(
        rotate(videos, offset),
        PER_AUTHOR,
        this.viewerDid,
        OWN_PER_AUTHOR,
      )
      if (cursor) this.pos = Number(cursor) || 0
    }

    const feed: app.bsky.feed.defs.FeedViewPost[] = []
    while (feed.length < limit && this.pos < this.order.length) {
      const post = this.order[this.pos++]
      if (this.seen.has(post.uri)) continue
      this.seen.add(post.uri)
      feed.push({post})
    }

    let pages = 0
    while (feed.length < limit && pages++ < MAX_PAGES) {
      if (this.buffer.length > 0) {
        feed.push(this.buffer.shift()!)
        continue
      }

      let res: FeedAPIResponse
      try {
        res = await this.inner.fetch({
          cursor: this.innerCursor,
          limit,
          signal,
        })
      } catch {
        break
      }

      const videos = res.feed.filter(
        item => hasVideo(item.post) && !this.seen.has(item.post.uri),
      )
      for (const item of videos) this.seen.add(item.post.uri)
      this.buffer.push(...videos)
      this.innerCursor = res.cursor

      if (!res.cursor) {
        if (
          videos.length === 0 &&
          this.buffer.length === 0 &&
          this.cycles > 0
        ) {
          break
        }
        this.cycles++
        this.innerCursor = undefined
        // دورة جديدة: نسمح بتكرار المقاطع حتى لا تنتهي الريلز.
        this.seen.clear()
      }
    }

    return {
      cursor: INNER + (this.innerCursor ?? ''),
      feed,
    }
  }
}
