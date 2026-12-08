import {type Client} from '@atproto/lex'

import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

const PRIMARY_TAG = 'هاتف'
const EXTRA_TAGS = [
  'هواتف',
  'موبايل',
  'مبايل',
  'جوال',
  'جوالات',
  'صيانة_الهواتف',
  'صيانة_موبايل',
  'صيانة_مبايل',
  'صيانة_الجوال',
  'اصلاح_الهواتف',
  'إصلاح_الهواتف',
  'اصلاح_موبايل',
  'تصليح_هواتف',
  'تصليح_موبايل',
  'شاشات_هواتف',
  'بطاريات_هواتف',
  'قطع_غيار_هواتف',
  'برمجة_هواتف',
  'phonerepair',
  'mobile_repair',
  'phone_repair',
]

function withRealTime(
  post: app.bsky.feed.defs.PostView,
): app.bsky.feed.defs.PostView {
  // searchPostsV2 sets indexedAt to the search-index time, which makes old
  // posts look freshly published. The record's createdAt is the real time.
  const rec = post.record as {createdAt?: string} | undefined
  if (rec?.createdAt) post.indexedAt = rec.createdAt as typeof post.indexedAt
  return post
}

/**
 * A feed over phone-related hashtags, merged into one stream. Used by the
 * "هواتف" Home tab, so it goes through the same feed engine as Discover.
 */
export class PhoneFeedAPI implements FeedAPI {
  client: Client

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
      app.bsky.feed.searchPostsV2,
      {
        query: `#${tag}`,
        limit,
        sort: 'latest',
        ...(cursor ? {cursor} : {}),
      },
      {signal},
    )
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const data = await this.search(PRIMARY_TAG, 1)
    const post = data.posts[0]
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
    const tags = cursor ? [PRIMARY_TAG] : [PRIMARY_TAG, ...EXTRA_TAGS]
    const settled = await Promise.allSettled(
      tags.map(tag => this.search(tag, limit, cursor, signal)),
    )
    const seen = new Set<string>()
    const feed: app.bsky.feed.defs.FeedViewPost[] = []
    for (const s of settled) {
      if (s.status !== 'fulfilled') continue
      for (const p of s.value.posts) {
        if (seen.has(p.uri)) continue
        seen.add(p.uri)
        feed.push({post: withRealTime(p)})
      }
    }
    const primary = settled[0]
    return {
      feed,
      cursor: primary?.status === 'fulfilled' ? primary.value.cursor : undefined,
    }
  }
}
