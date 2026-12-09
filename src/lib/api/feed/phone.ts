import {type Client} from '@atproto/lex'

import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

const PRIMARY_TAG = 'هواتف'
const EXTRA_TAGS = [
  'هاتف',
  'جوال',
  'جوالات',
  'موبايل',
  'مبايل',
  'صيانة هواتف',
  'صيانة جوال',
  'صيانة موبايل',
  'قطع غيار هواتف',
  'شاشة هواتف',
  'شاشات هواتف',
  'بطارية هواتف',
  'برمجة هواتف',
  'ايفون',
  'سامسونج',
  'شاومي',
  'ريلمي',
  'هواوي',
]

function encodeCursor(tag: string, cursor?: string) {
  return JSON.stringify({tag, cursor})
}

function decodeCursor(raw: string): {tag: string; cursor?: string} | null {
  try {
    const parsed = JSON.parse(raw) as {tag?: unknown; cursor?: unknown}
    if (typeof parsed.tag !== 'string') return null
    return {
      tag: parsed.tag,
      cursor: typeof parsed.cursor === 'string' ? parsed.cursor : undefined,
    }
  } catch {
    return null
  }
}

/** Stay on the current tag while it pages, then move to the next one. */
function nextCursor(tags: string[], index: number, cursor?: string) {
  if (cursor) return encodeCursor(tags[index], cursor)
  const nextTag = tags[index + 1]
  return nextTag ? encodeCursor(nextTag) : undefined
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

/**
 * A feed over phone-related hashtags, merged into one stream. Used by the
 * "هواتف" Home tab, so it goes through the same feed engine as Discover.
 */
export class PhoneFeedAPI implements FeedAPI {
  client: Client
  /** Tags walked for the current pagination chain, in order. */
  private tags: string[] = [PRIMARY_TAG, ...EXTRA_TAGS]
  private tagIndex = 0
  /** Bumped on every top-page fetch so refresh lands on other tags. */
  private rotation = 0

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
        lang: 'ar',
        ...(cursor ? {cursor} : {}),
      },
      {signal},
    )
  }

  private startChain() {
    /*
     * One tag holds a few pages at most, so a chain that only follows the
     * primary tag ends after a couple of pages and a refresh returns the same
     * posts. Each top-page fetch starts the chain on a different window of
     * tags, so the tab keeps going deeper and refresh brings other posts.
     */
    this.rotation += 1
    const offset = this.rotation % EXTRA_TAGS.length
    const rotated = [...EXTRA_TAGS.slice(offset), ...EXTRA_TAGS.slice(0, offset)]
    this.tags = [PRIMARY_TAG, ...rotated]
    this.tagIndex = 0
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
    let innerCursor: string | undefined
    if (!cursor) {
      this.startChain()
    } else {
      const decoded = decodeCursor(cursor)
      if (decoded) {
        const at = this.tags.indexOf(decoded.tag)
        this.tagIndex = at === -1 ? 0 : at
        innerCursor = decoded.cursor
      }
    }

    for (let attempt = 0; attempt < this.tags.length; attempt++) {
      const tag = this.tags[this.tagIndex] ?? PRIMARY_TAG
      const res = await this.search(tag, limit, innerCursor, signal)
      const feed = res.posts.map(post => ({post: withRealTime(post)}))
      if (feed.length > 0) {
        const next = nextCursor(this.tags, this.tagIndex, res.cursor)
        return {feed, cursor: next}
      }
      this.tagIndex += 1
      innerCursor = undefined
    }

    return {feed: [], cursor: undefined}
  }
}
