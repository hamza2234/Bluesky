import {type app} from '#/lexicons'

/** أسماء العلامات كما تظهر في عنوان التجميع. */
const LABELS: Record<string, string> = {
  apple: 'Apple',
  samsung: 'Samsung',
  xiaomi: 'Xiaomi',
  huawei: 'Huawei',
  honor: 'Honor',
  oppo: 'Oppo',
  vivo: 'Vivo',
  realme: 'Realme',
  infinix: 'Infinix',
  tecno: 'Tecno',
  nokia: 'Nokia',
  oneplus: 'OnePlus',
  motorola: 'Motorola',
  sony: 'Sony',
  google: 'Google',
  blackshark: 'Black Shark',
  itel: 'Itel',
  lenovo: 'Lenovo',
}

/**
 * كلمات تدل على العلامة داخل نص المنشور: أسماء العلامات وفئاتها الشائعة
 * بالعربية والإنجليزية. الأطول أولًا حتى لا يسبق «redmi» كلمة «mi».
 */
const ALIASES = (
  [
    ['black shark', 'blackshark'],
    ['oneplus', 'oneplus'],
    ['one plus', 'oneplus'],
    ['motorola', 'motorola'],
    ['samsung', 'samsung'],
    ['xiaomi', 'xiaomi'],
    ['huawei', 'huawei'],
    ['infinix', 'infinix'],
    ['lenovo', 'lenovo'],
    ['iphone', 'apple'],
    ['apple', 'apple'],
    ['redmi', 'xiaomi'],
    ['poco', 'xiaomi'],
    ['pixel', 'google'],
    ['google', 'google'],
    ['honor', 'honor'],
    ['realme', 'realme'],
    ['nokia', 'nokia'],
    ['tecno', 'tecno'],
    ['oppo', 'oppo'],
    ['vivo', 'vivo'],
    ['sony', 'sony'],
    ['itel', 'itel'],
    ['mi', 'xiaomi'],
    ['بلاك شارب', 'blackshark'],
    ['ون بلس', 'oneplus'],
    ['ونبلس', 'oneplus'],
    ['موتورولا', 'motorola'],
    ['سامسونج', 'samsung'],
    ['سامسونغ', 'samsung'],
    ['جالكسي', 'samsung'],
    ['شاومي', 'xiaomi'],
    ['ريدمي', 'xiaomi'],
    ['بوكو', 'xiaomi'],
    ['هواوي', 'huawei'],
    ['انفينكس', 'infinix'],
    ['إنفينكس', 'infinix'],
    ['لينوفو', 'lenovo'],
    ['ايفون', 'apple'],
    ['آيفون', 'apple'],
    ['ابل', 'apple'],
    ['أبل', 'apple'],
    ['بيكسل', 'google'],
    ['جوجل', 'google'],
    ['هونر', 'honor'],
    ['ريلمي', 'realme'],
    ['نوكيا', 'nokia'],
    ['تكنو', 'tecno'],
    ['أوبو', 'oppo'],
    ['اوبو', 'oppo'],
    ['فيفو', 'vivo'],
    ['سوني', 'sony'],
    ['ايتل', 'itel'],
    ['آيتل', 'itel'],
  ] as Array<[alias: string, brand: string]>
).sort((a, b) => b[0].length - a[0].length)

const LATIN_WORD = /^[a-z0-9 ]+$/

const LATIN_MATCHERS: Array<[RegExp, string]> = ALIASES.filter(([alias]) =>
  LATIN_WORD.test(alias),
).map(([alias, brand]) => [
  new RegExp(`(^|[^a-z0-9])${alias}([^a-z0-9]|$)`),
  brand,
])

const NON_LATIN_ALIASES = ALIASES.filter(([alias]) => !LATIN_WORD.test(alias))

export function brandLabel(brand: string): string {
  return LABELS[brand] ?? brand
}

/** نصّ المنشور كما يكتبه صاحبه، أو سلسلة فارغة إن لم يكن منشورًا نصيًا. */
export function postText(post: app.bsky.feed.defs.PostView): string {
  const record = post.record as {text?: string} | undefined
  return typeof record?.text === 'string' ? record.text : ''
}

/** العلامة التجارية التي يتحدث عنها المنشور، أو null إن لم تُذكر. */
export function detectBrand(text: string): string | null {
  const lower = text.toLowerCase()
  for (const [matcher, brand] of LATIN_MATCHERS) {
    if (matcher.test(lower)) return brand
  }
  for (const [alias, brand] of NON_LATIN_ALIASES) {
    if (lower.includes(alias)) return brand
  }
  return null
}

/**
 * ترتيب مستقر يجمع منشورات العلامة الواحدة متجاورة مع حفظ ترتيب أول ظهور
 * لكل علامة (ومنشورات بلا علامة تبقى في مواضعها النسبية).
 */
export function groupByBrand<T>(items: T[], textOf: (item: T) => string): T[] {
  const buckets = new Map<string, T[]>()
  const order: string[] = []
  items.forEach((item, index) => {
    const brand = detectBrand(textOf(item))
    const key = brand ?? `\u0000${index}`
    const bucket = buckets.get(key)
    if (bucket) {
      bucket.push(item)
    } else {
      buckets.set(key, [item])
      order.push(key)
    }
  })
  const out: T[] = []
  for (const key of order) {
    const bucket = buckets.get(key)
    if (bucket) out.push(...bucket)
  }
  return out
}
