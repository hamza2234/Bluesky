import {type Client} from '@atproto/lex'

import {getPool, nextTurn, rotate} from '#/features/phonex/app-feed'
import {groupByBrand, postText} from '#/features/phonex/brand-group'
import {MaintenanceBuffer} from '#/features/phonex/maintenance'
import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

/** عدد منشورات مستخدمي التطبيق المثبّتة في أعلى الصفحة الأولى. */
const PINNED = 12

/** بادئة مؤشر الصفحة. */
const INNER = 'f:'

/**
 * «فور يو»: منشورات مستخدمي التطبيق أولًا، ثم أحدث منشورات صيانة الهواتف
 * العربية من الشبكة مباشرة.
 *
 * الخلاصات الرسمية (الاكتشاف و«Popular With Friends») تُخزَّن عند Bluesky
 * دقائق طويلة، فتظهر جامدة عند السحب وتخلط محتوى غير عربي وغير صيانة. لذلك
 * صار المصدر بحثًا حيًّا بكلمات صيانة عربية (`sort: latest`, `lang: ar`)
 * تُجلب دفعة كبيرة منه مرة واحدة وتُصرف الصفحات من الذاكرة فورًا.
 */
export class ForYouFeedAPI implements FeedAPI {
  client: Client
  viewerDid?: string
  private buf: MaintenanceBuffer
  private seen = new Set<string>()
  private page = 0
  private turn = nextTurn()

  constructor({client, viewerDid}: {client: Client; viewerDid?: string}) {
    this.client = client
    this.viewerDid = viewerDid
    this.buf = new MaintenanceBuffer(client)
  }

  async peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    const [post] = await this.buf.take(1)
    if (post) return {post}
    const pool = await getPool(this.client, this.viewerDid)
    if (pool[0]) return {post: pool[0]}
    throw new Error('No posts')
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
      /* كل سحب يبدأ من كلمات بحث مختلفة، فتتغيّر القائمة حتى لو لم يُنشر
         جديد، ويبقى الترتيب من الأحدث للأقدم داخل الكلمات نفسها. */
      this.buf.reset(this.turn * 3)
      this.page = 0
    }

    const out: app.bsky.feed.defs.FeedViewPost[] = []
    const push = (item: app.bsky.feed.defs.FeedViewPost) => {
      const uri = item.post?.uri
      if (!uri || this.seen.has(uri)) return
      this.seen.add(uri)
      out.push(item)
    }

    /* منشورات مستخدمي التطبيق تتقدّم الصفحة الأولى كما هي الحال الآن. */
    let poolRest: app.bsky.feed.defs.FeedViewPost[] = []
    if (fresh) {
      /* المخزون المخزّن يكفي هنا: الجديد يأتي من البحث الحي، وإعادة جلب
         12 مستخدمًا في كل سحب تُبطئ التحديث بلا فائدة. */
      const pool = await getPool(this.client, this.viewerDid, {
        fresh: false,
        signal,
      }).catch(() => [])
      const rotated = rotate(pool, this.turn * 2)
      for (const post of rotated.slice(0, PINNED)) push({post})
      poolRest = rotated.slice(PINNED).map(post => ({post}))
    }

    const posts = await this.buf.take(limit, signal).catch(() => [])
    for (const post of posts) push({post})

    /* لا نترك الخلاصة فارغة إن فشل البحث: منشورات مستخدمي التطبيق تكفي. */
    if (out.length < limit) {
      for (const item of poolRest) {
        if (out.length >= limit) break
        push(item)
      }
    }

    this.page++
    const feed = groupByBrand(out, item => postText(item.post))
    /* مخزون نفد ولا نتائج جديدة: نُغلق الصفحات بدل طلب بلا نتيجة. */
    const exhausted = posts.length === 0 && this.buf.size === 0 && !fresh
    return {
      cursor: exhausted ? undefined : INNER + this.page,
      feed,
    }
  }
}
