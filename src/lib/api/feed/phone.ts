import {type Client} from '@atproto/lex'

import {
  capPerAuthor,
  getPool,
  nextTurn,
  type PostView,
  rotate,
} from '#/features/phonex/app-feed'
import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** حدّ ظهور الحساب في الصفحة الواحدة؛ الزائد يُؤجَّل ولا يُحذف. */
const PER_AUTHOR = 4

/** منشورات صاحب الجهاز تظهر أكثر. */
const OWN_PER_AUTHOR = 10

/**
 * تغذية «هواتف»: كل منشورات مستخدمي تطبيق فون إكس، الأحدث أولًا كما في
 * خلاصات Bluesky، مع دورة تبدأ من موضع مختلف في كل سحب.
 *
 * القراءة من Bluesky مباشرة؛ صفحات الاكتشاف وحدها تعرض بقية الشبكة.
 */
export class PhoneFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private turn = nextTurn()
  private order: PostView[] | null = null
  private pos = 0
  private seen = new Set<string>()

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const pool = await getPool(this.client, this.viewerDid)
    const post = pool[0]
    if (!post) throw new Error('No posts')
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
    if (!this.order) {
      const pool = await getPool(this.client, this.viewerDid, {
        fresh: !cursor,
        signal,
      })
      if (pool.length === 0) return {feed: []}
      const offset = this.turn * Math.max(1, Math.floor(limit / 2))
      this.order = capPerAuthor(
        rotate(pool, offset),
        PER_AUTHOR,
        this.viewerDid,
        OWN_PER_AUTHOR,
      )
      if (cursor) this.pos = Number(cursor) || 0
    }

    const feed: app.bsky.feed.defs.FeedViewPost[] = []
    while (this.pos < this.order.length && feed.length < limit) {
      const post = this.order[this.pos++]
      if (this.seen.has(post.uri)) continue
      this.seen.add(post.uri)
      feed.push({post})
    }

    return {
      cursor: this.pos < this.order.length ? String(this.pos) : undefined,
      feed,
    }
  }
}
