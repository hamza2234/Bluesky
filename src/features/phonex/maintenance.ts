import {type Client} from '@atproto/lex'

import {app} from '#/lexicons'

export type PostView = app.bsky.feed.defs.PostView

/**
 * كلمات البحث التي تُجلب بـ«الأحدث» من الشبكة. الهدف صيانة الهواتف بالعربية،
 * لا خلاصة عامة: كل كلمة تُرجع مئات المنشورات الحديثة، والدمج بينها يعطي
 * مخزونًا يكفي عدة صفحات بلا انتظار.
 */
export const MAINTENANCE_QUERIES = [
  'صيانة',
  'مخطط',
  'شحن',
  'شاشة',
  'بوردة',
  'بطارية',
  'سوفت وير',
  'فورمات',
  'ايسي',
  'قفلة',
  'كاميرا',
  'تاتش',
]

const ARABIC = /[\u0600-\u06FF]/
const KEYWORD =
  /صيان|مخطط|بورد|شحن|شاش|بطاري|سوفت|فلاش|فورمات|ايسي|قفل|تصليح|هاتف|جوال|جهاز|مقاوم|دائر|كاميرا|باور|تاتش|لمس|سنسور|حسا|ايسى|بورده|شاشه|بطاريه/i

/** هل المنشور نص عربي يخص صيانة الهواتف؟ */
export function isMaintenanceArabic(text: string): boolean {
  if (!ARABIC.test(text)) return false
  return KEYWORD.test(text)
}

export function postTextOf(post: PostView): string {
  const rec = post.record as {text?: string} | undefined
  return rec?.text || ''
}

export function postCreatedAt(post: PostView): number {
  const rec = post.record as {createdAt?: string} | undefined
  const at = Date.parse(rec?.createdAt || '')
  return Number.isFinite(at) ? at : Date.parse(post.indexedAt || '') || 0
}

/** أقصى ما يقبله `searchPosts` في الطلب الواحد. */
const PER_QUERY = 100

export type MaintenanceResult = {
  posts: PostView[]
  cursors: Record<string, string | undefined>
  /** هل وُجد منشور جديد لم يكن في المخزون السابق؟ */
  exhausted: boolean
}

/**
 * جلب دفعة منشورات صيانة عربية حديثة من عدة كلمات بحث بالتوازي.
 *
 * كل كلمة تُطلب بـ`sort: latest` و`lang: ar`، ثم تُدمج النتائج وتُصفّى
 * (عربي + كلمة صيانة) وتُنزّل بالأحدث. المؤشرات تُعاد كي تستمر الصفحات
 * التالية من حيث انتهت كل كلمة بدل إعادة جلب نفس المنشورات.
 */
export async function searchMaintenance(
  client: Client,
  {
    signal,
    cursors = {},
    queries = MAINTENANCE_QUERIES,
    perQuery = PER_QUERY,
  }: {
    signal?: AbortSignal
    cursors?: Record<string, string | undefined>
    queries?: string[]
    perQuery?: number
  } = {},
): Promise<MaintenanceResult> {
  const run = async (q: string, arabicOnly: boolean) => {
    try {
      const data = await client.call(
        app.bsky.feed.searchPosts,
        {
          q,
          sort: 'latest',
          limit: perQuery,
          cursor: cursors[q],
          ...(arabicOnly ? {lang: 'ar'} : {}),
        },
        {signal},
      )
      return {q, posts: data.posts ?? [], cursor: data.cursor}
    } catch {
      return {q, posts: [], cursor: undefined}
    }
  }

  let results = await Promise.all(queries.map(q => run(q, true)))
  let posts = collect(results, cursors)

  /*
   * بعض المنشورات العربية تُوسم بلغة أخرى أو بلا لغة، فيُفرغها مرشّح اللغة.
   * إن قلّ الناتج نُعيد البحث بلا مرشّح اللغة ونرشّح نحن بالعربية.
   */
  if (posts.posts.length < 5) {
    const retry = await Promise.all(queries.map(q => run(q, false)))
    results = results.concat(retry)
    posts = collect(results, cursors)
  }

  return posts
}

/** دمج نتائج الكلمات وترشيحها وتنزيلها بالأحدث. */
function collect(
  results: Array<{
    q: string
    posts: PostView[]
    cursor: string | undefined
  }>,
  cursors: Record<string, string | undefined>,
): MaintenanceResult {
  const next: Record<string, string | undefined> = {...cursors}
  const seen = new Set<string>()
  const posts: PostView[] = []
  for (const r of results) {
    if (r.posts.length > 0) next[r.q] = r.cursor
    for (const post of r.posts) {
      if (seen.has(post.uri)) continue
      seen.add(post.uri)
      if (!isMaintenanceArabic(postTextOf(post))) continue
      posts.push(post)
    }
  }
  posts.sort((a, b) => postCreatedAt(b) - postCreatedAt(a))
  const advanced = results.some(r => r.posts.length > 0)
  return {posts, cursors: next, exhausted: !advanced}
}

/**
 * يحتفظ بمخزون منشورات الصيانة في الذاكرة ويُخرج الصفحات منه فورًا، فلا
 * ينتظر المستخدم الشبكة عند كل سحب: الدفعة تُجلب مرة واحدة وتُصرف بسرعة.
 */
export class MaintenanceBuffer {
  private buf: PostView[] = []
  private cursors: Record<string, string | undefined> = {}
  private round = 0
  private done = false

  constructor(private client: Client) {}

  reset(offset = 0) {
    this.buf = []
    this.cursors = {}
    this.round = offset
    this.done = false
  }

  get size() {
    return this.buf.length
  }

  /** جلب دفعة جديدة. تُعيد عدد ما أُضيف. */
  async fill(signal?: AbortSignal, perQuery = PER_QUERY): Promise<number> {
    if (this.done) return 0
    const start = this.round % MAINTENANCE_QUERIES.length
    const queries = Array.from({length: 4}, (_, i) =>
      MAINTENANCE_QUERIES[(start + i) % MAINTENANCE_QUERIES.length],
    )
    this.round += queries.length
    const res = await searchMaintenance(this.client, {
      signal,
      cursors: this.cursors,
      queries,
      perQuery,
    })
    this.cursors = res.cursors
    if (res.exhausted && this.round >= MAINTENANCE_QUERIES.length) {
      this.done = true
    }
    const have = new Set(this.buf.map(p => p.uri))
    const added = res.posts.filter(p => !have.has(p.uri))
    this.buf.push(...added)
    this.buf.sort((a, b) => postCreatedAt(b) - postCreatedAt(a))
    return added.length
  }

  /** سحب حتى `n` منشورًا (أو حتى ينتهي المخزون). */
  async take(n: number, signal?: AbortSignal): Promise<PostView[]> {
    let guard = 0
    while (this.buf.length < n && !this.done && guard++ < 3) {
      const added = await this.fill(signal)
      if (added === 0) break
    }
    return this.buf.splice(0, n)
  }
}
