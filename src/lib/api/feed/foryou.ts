import {type AtUriString, type Client} from '@atproto/lex'

import {PROD_DEFAULT_FEED} from '#/lib/constants'
import {getPool} from '#/features/phonex/app-feed'
import {groupByBrand, postText} from '#/features/phonex/brand-group'
import {type app} from '#/lexicons'
import {CustomFeedAPI} from './custom'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** عدد منشورات مستخدمي التطبيق المثبّتة في أعلى الصفحة الأولى. */
const PINNED = 10

/** منشوران من الاكتشاف مقابل منشور من «Popular With Friends». */
const DISCOVER_PER_FRIEND = 2

/** «Popular With Friends» — خلاصة رسمية من فريق Bluesky. */
export const POPULAR_WITH_FRIENDS =
  'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/with-friends'

/** مؤشر مركّب يحمل مؤشري المصدرين معًا. */
const INNER = 'd:'

type Cursor = {d?: string; f?: string}

function encodeCursor(c: Cursor): string {
  return INNER + JSON.stringify({d: c.d ?? '', f: c.f ?? ''})
}

function decodeCursor(raw: string | undefined): Cursor {
  if (!raw) return {}
  if (!raw.startsWith(INNER)) return {}
  try {
    const v = JSON.parse(raw.slice(INNER.length)) as Cursor
    return {d: v.d || undefined, f: v.f || undefined}
  } catch {
    return {}
  }
}

/**
 * «فور يو»: منشورات مستخدمي التطبيق مثبّتة في الأعلى، ثم مزج بين خلاصة
 * الاكتشاف و«Popular With Friends» بنسبة ٢:١ مع حذف المكرر، ثم تجميع
 * منشورات العلامة الواحدة متجاورة حتى يظهر عنوانها مرة واحدة.
 */
export class ForYouFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private discover: CustomFeedAPI
  private friends: CustomFeedAPI
  private seen = new Set<string>()

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
    this.discover = new CustomFeedAPI({
      client,
      feedParams: {feed: PROD_DEFAULT_FEED('whats-hot') as AtUriString},
    })
    this.friends = new CustomFeedAPI({
      client,
      feedParams: {feed: POPULAR_WITH_FRIENDS},
    })
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    return this.discover.peekLatest()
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
    const cur = decodeCursor(cursor)
    const fresh = !cursor
    /* تحديث السحب يبدأ من جديد: نُفرغ الذاكرة كي لا تُحجب منشورات جديدة. */
    if (fresh) this.seen.clear()

    const [discover, friends] = await Promise.all([
      this.discover
        .fetch({cursor: cur.d, limit, signal})
        .catch(() => ({feed: [], cursor: undefined})),
      this.friends
        .fetch({
          cursor: cur.f,
          limit: Math.max(3, Math.ceil(limit / 2)),
          signal,
        })
        .catch(() => ({feed: [], cursor: undefined})),
    ])

    let pinned: app.bsky.feed.defs.FeedViewPost[] = []
    if (fresh) {
      const pool = await getPool(this.client, this.viewerDid, {
        fresh: true,
        signal,
      }).catch(() => [])
      pinned = pool.slice(0, PINNED).map(post => ({post}))
    }

    const out: app.bsky.feed.defs.FeedViewPost[] = []
    const push = (item: app.bsky.feed.defs.FeedViewPost) => {
      const uri = item.post?.uri
      if (!uri || this.seen.has(uri)) return
      this.seen.add(uri)
      out.push(item)
    }

    for (const item of pinned) push(item)

    const d = discover.feed ?? []
    const f = friends.feed ?? []
    let di = 0
    let fi = 0
    while (out.length < limit && (di < d.length || fi < f.length)) {
      for (let k = 0; k < DISCOVER_PER_FRIEND && di < d.length; k++) {
        if (out.length >= limit) break
        push(d[di++])
      }
      if (fi < f.length && out.length < limit) push(f[fi++])
      if (di >= d.length && fi >= f.length) break
      if (fi >= f.length) {
        while (di < d.length && out.length < limit) push(d[di++])
      }
    }

    return {
      cursor: encodeCursor({d: discover.cursor, f: friends.cursor}),
      feed: groupByBrand(out, item => postText(item.post)),
    }
  }
}
