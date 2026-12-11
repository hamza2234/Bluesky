import {type Client} from '@atproto/lex'

import {
  capPerAuthor,
  getPool,
  nextTurn,
  type PostView,
  rotate,
} from '#/features/phonex/app-feed'
import {MaintenanceBuffer} from '#/features/phonex/maintenance'
import {type app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** حدّ مقاطع الحساب في الصفحة؛ الزائد يُؤجَّل ولا يُحذف. */
const PER_AUTHOR = 2

/** مقاطع صاحب الجهاز تظهر أكثر. */
const OWN_PER_AUTHOR = 10

/** بادئة المؤشر. */
const INNER = 'r:'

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
 * الريلز: مقاطع مستخدمي التطبيق أولًا، ثم أحدث مقاطع صيانة الهواتف العربية
 * من بحث الشبكة الحي. المخزون يُجلب دفعة واحدة ويُصرف من الذاكرة، فلا يظهر
 * «لا توجد مقاطع» أثناء التمرير.
 */
export class ReelsFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private buf: MaintenanceBuffer
  private turn = nextTurn()
  private order: PostView[] = []
  private pos = 0
  private seen = new Set<string>()
  private cycles = 0

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
    this.buf = new MaintenanceBuffer(client)
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const pool = await getPool(this.client, this.viewerDid)
    const post = pool.find(p => hasVideo(p))
    if (post) return {post}
    const [found] = await this.buf.take(20)
    if (found && hasVideo(found)) return {post: found}
    throw new Error('No reels')
  }

  private async reloadPool(signal?: AbortSignal, fresh = false) {
    const pool = await getPool(this.client, this.viewerDid, {
      fresh,
      signal,
    }).catch(() => [])
    const videos = pool.filter(p => hasVideo(p))
    const offset = this.turn * Math.max(1, Math.floor(30 / 2))
    this.order = capPerAuthor(
      rotate(videos, offset),
      PER_AUTHOR,
      this.viewerDid,
      OWN_PER_AUTHOR,
    )
    this.pos = 0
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
    const fresh = !cursor
    if (fresh) {
      this.seen.clear()
      this.buf.reset(this.turn * 3)
      this.pos = 0
      this.cycles = 0
      await this.reloadPool(signal, false)
    }

    const feed: app.bsky.feed.defs.FeedViewPost[] = []
    const push = (post: PostView) => {
      if (!post?.uri || this.seen.has(post.uri)) return false
      this.seen.add(post.uri)
      feed.push({post})
      return true
    }

    /* ١) مقاطع مستخدمي التطبيق. */
    while (feed.length < limit && this.pos < this.order.length) {
      push(this.order[this.pos++])
    }

    /* ٢) أحدث مقاطع الصيانة من الشبكة. */
    let guard = 0
    while (feed.length < limit && guard++ < 3) {
      const posts = await this.buf.take(limit, signal).catch(() => [])
      if (posts.length === 0) break
      for (const post of posts) {
        if (feed.length >= limit) break
        if (hasVideo(post)) push(post)
      }
    }

    /* ٣) نفد الاثنان: نعيد دورة المخزون كي لا تنتهي الريلز. */
    if (feed.length === 0 && this.cycles < 2) {
      this.cycles++
      this.seen.clear()
      this.buf.reset()
      await this.reloadPool(signal, false)
      while (feed.length < limit && this.pos < this.order.length) {
        push(this.order[this.pos++])
      }
    }

    const exhausted = feed.length === 0
    return {
      cursor: exhausted ? undefined : INNER + (this.pos + this.cycles * 100000),
      feed,
    }
  }
}
