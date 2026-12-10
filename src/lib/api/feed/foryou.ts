import {type AtUriString, type Client} from '@atproto/lex'

import {PROD_DEFAULT_FEED} from '#/lib/constants'
import {getPool} from '#/features/phonex/app-feed'
import {groupByBrand, postText} from '#/features/phonex/brand-group'
import {app} from '#/lexicons'
import {CustomFeedAPI} from './custom'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** عدد منشورات مستخدمي التطبيق المثبّتة في أعلى الصفحة الأولى. */
const PINNED = 12

/** بادئة تميّز مؤشر خلاصة الاكتشاف عن مؤشراتنا. */
const INNER = 'd:'

/**
 * «فور يو»: خلاصة الاكتشاف كما هي، لكن منشورات مستخدمي التطبيق تُثبَّت في
 * أعلى الصفحة الأولى دائمًا، ثم تُجمع منشورات العلامة الواحدة متجاورة حتى
 * يظهر عنوان العلامة مرة واحدة في الخلاصة. بقية الصفحات تمرّ إلى الاكتشاف.
 */
export class ForYouFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private inner: CustomFeedAPI

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
    this.inner = new CustomFeedAPI({
      client,
      feedParams: {feed: PROD_DEFAULT_FEED('whats-hot') as AtUriString},
    })
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    return this.inner.peekLatest()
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
      const page = await this.inner.fetch({
        cursor: cursor.slice(INNER.length),
        limit,
        signal,
      })
      return {
        ...page,
        feed: groupByBrand(page.feed, item => postText(item.post)),
      }
    }

    const [pool, first] = await Promise.all([
      getPool(this.client, this.viewerDid, {fresh: true, signal}).catch(
        () => [],
      ),
      this.inner.fetch({cursor: undefined, limit, signal}),
    ])

    const pinned = pool.slice(0, PINNED).map(post => ({post}))
    const seen = new Set(pinned.map(item => item.post.uri))
    const feed = [
      ...pinned,
      ...first.feed.filter(item => !seen.has(item.post.uri)),
    ]

    return {
      cursor: first.cursor ? INNER + first.cursor : undefined,
      feed: groupByBrand(feed, item => postText(item.post)),
    }
  }
}
