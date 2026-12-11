import {type AtUriString, type Client} from '@atproto/lex'

import {PROD_DEFAULT_FEED} from '#/lib/constants'
import {getPool, nextTurn} from '#/features/phonex/app-feed'
import {groupByBrand, postText} from '#/features/phonex/brand-group'
import {app} from '#/lexicons'
import {CustomFeedAPI} from './custom'
import {FollowingFeedAPI} from './following'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** عدد منشورات مستخدمي التطبيق المثبّتة في أعلى الصفحة الأولى. */
const PINNED = 12

/** منشوران من الاكتشاف مقابل منشور من «Popular With Friends». */
const DISCOVER_PER_FRIEND = 2

/** «Popular With Friends» — خلاصة رسمية من فريق Bluesky. */
export const POPULAR_WITH_FRIENDS =
  'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/with-friends'

/** كلمات بحث عربية تُقرأ بـ«الأحدث» فتُغيّر الصفحة مع كل سحب. */
const LATEST_QUERIES = ['ايفون', 'سامسونج', 'شاومي', 'هواوي', 'جوال']

/** مؤشر مركّب يحمل مؤشرات المصادر معًا. */
const INNER = 'd:'

type Cursor = {d?: string; f?: string; t?: string; s?: string; q?: number}

function postTime(post: app.bsky.feed.defs.PostView): number {
  const rec = post?.record as {createdAt?: string} | undefined
  const at = Date.parse(rec?.createdAt || '')
  return Number.isFinite(at) ? at : Date.parse(post?.indexedAt || '') || 0
}

function encodeCursor(c: Cursor): string {
  return (
    INNER +
    JSON.stringify({
      d: c.d ?? '',
      f: c.f ?? '',
      t: c.t ?? '',
      s: c.s ?? '',
      q: c.q ?? 0,
    })
  )
}

function decodeCursor(raw: string | undefined): Cursor {
  if (!raw) return {}
  if (!raw.startsWith(INNER)) return {}
  try {
    const v = JSON.parse(raw.slice(INNER.length)) as Cursor
    return {
      d: v.d || undefined,
      f: v.f || undefined,
      t: v.t || undefined,
      s: v.s || undefined,
      q: typeof v.q === 'number' ? v.q : 0,
    }
  } catch {
    return {}
  }
}

/**
 * «فور يو»: منشورات مستخدمي التطبيق مثبّتة في الأعلى، ثم مزج بين الاكتشاف
 * و«Popular With Friends» و«متابَعينك» وأحدث المنشورات العربية عن الجوالات
 * مع حذف المكرر، ثم تجميع منشورات العلامة الواحدة متجاورة.
 *
 * خلاصات Bluesky الرسمية تُخزَّن عندها دقائق، فتظهر جامدة عند السحب؛ لذلك
 * نضيف مصدرين لا يُخزَّنان (خط الزمن وأحدث المنشورات) وندوّر ذيل مخزون
 * مستخدمي التطبيق، فتتغيّر الصفحة مع كل سحب حتى لو لم يُنشر جديد.
 */
export class ForYouFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private discover: CustomFeedAPI
  private friends: CustomFeedAPI
  private following: FollowingFeedAPI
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
    this.following = new FollowingFeedAPI({client})
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    return this.discover.peekLatest()
  }

  private async latest(
    q: number,
    cursor: string | undefined,
    limit: number,
    signal?: AbortSignal,
  ): Promise<{feed: app.bsky.feed.defs.FeedViewPost[]; cursor?: string}> {
    const query = LATEST_QUERIES[q % LATEST_QUERIES.length]
    const data = await this.client.call(
      app.bsky.feed.searchPosts,
      {q: query, sort: 'latest', limit, cursor},
      {signal},
    )
    return {
      feed: (data.posts ?? []).map(post => ({post})),
      cursor: data.cursor,
    }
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
    const qIndex = fresh ? nextTurn() % LATEST_QUERIES.length : (cur.q ?? 0)

    const [discover, friends, following, latest] = await Promise.all([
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
      this.following
        .fetch({cursor: cur.t, limit})
        .catch(() => ({feed: [], cursor: undefined})),
      this.latest(
        qIndex,
        cur.s,
        Math.max(6, Math.ceil(limit / 2)),
        signal,
      ).catch(() => ({feed: [], cursor: undefined})),
    ])

    let pinned: app.bsky.feed.defs.FeedViewPost[] = []
    let poolRest: app.bsky.feed.defs.FeedViewPost[] = []
    if (fresh) {
      const pool = await getPool(this.client, this.viewerDid, {
        fresh: true,
        signal,
      }).catch(() => [])
      pinned = pool.slice(0, PINNED).map(post => ({post}))
      poolRest = pool.slice(PINNED).map(post => ({post}))
    }

    const out: app.bsky.feed.defs.FeedViewPost[] = []
    const push = (item: app.bsky.feed.defs.FeedViewPost) => {
      const uri = item.post?.uri
      if (!uri || this.seen.has(uri)) return
      this.seen.add(uri)
      out.push(item)
    }

    for (const item of pinned) push(item)

    /*
     * بعد المثبّتة نُرتّب الباقي بالأحدث أولًا: المصادر الرسمية مُخزَّنة عند
     * Bluesky، فإن خلطناها بنسب ثابتة بقي الجديد في مكان متأخّر فبدا السحب
     * بلا أثر. الترتيب الزمني يُظهر أي منشور جديد مباشرة تحت المثبّتة.
     */
    const rest: app.bsky.feed.defs.FeedViewPost[] = []
    const pushRest = (item: app.bsky.feed.defs.FeedViewPost) => {
      const uri = item.post?.uri
      if (!uri || this.seen.has(uri)) return
      this.seen.add(uri)
      rest.push(item)
    }
    for (const item of poolRest) pushRest(item)
    for (const item of discover.feed ?? []) pushRest(item)
    for (const item of friends.feed ?? []) pushRest(item)
    for (const item of following.feed ?? []) pushRest(item)
    for (const item of latest.feed ?? []) pushRest(item)

    rest.sort((a, b) => postTime(b.post) - postTime(a.post))
    for (const item of rest) {
      if (out.length >= limit) break
      push(item)
    }

    return {
      cursor: encodeCursor({
        d: discover.cursor,
        f: friends.cursor,
        t: following.cursor,
        s: latest.cursor,
        q: qIndex,
      }),
      feed: groupByBrand(out, item => postText(item.post)),
    }
  }
}
