const DIACRITICS = /[\u064B-\u0652\u0670\u0640]/

function fold(ch: string): string {
  let c = ch.toLowerCase()
  if ('أإآٱ'.includes(c)) c = 'ا'
  else if (c === 'ى') c = 'ي'
  else if (c === 'ة') c = 'ه'
  else if (c === 'ؤ' || c === 'ئ') c = 'ء'
  return c
}

export function normAr(s: string): string {
  let out = ''
  for (const ch of String(s || '')) {
    if (DIACRITICS.test(ch)) continue
    out += fold(ch)
  }
  return out.replace(/\s+/g, ' ').trim()
}

/**
 * 0 = مطابق تمامًا، 1 = يبدأ بالكلمة، 2 = يحتويها، 3 = كل الكلمات موجودة،
 * 4 = تطابق تسلسلي (حروف متفرقة)، 99 = لا يطابق.
 */
export function smartScore(text: string, query: string): number {
  const t = normAr(text)
  const q = normAr(query)
  if (!q) return 0
  if (t === q) return 0
  if (t.startsWith(q)) return 1
  const idx = t.indexOf(q)
  if (idx >= 0) return 2 + idx / 1000
  const tokens = q.split(' ').filter(Boolean)
  if (tokens.length > 1 && tokens.every(tok => t.includes(tok))) return 3
  let i = 0
  for (const ch of t) {
    if (ch === q[i]) i++
    if (i === q.length) break
  }
  return i === q.length ? 4 : 99
}

function normMap(s: string): {out: string; map: number[]} {
  let out = ''
  const map: number[] = []
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (DIACRITICS.test(ch)) continue
    const c = fold(ch)
    out += /\s/.test(c) ? ' ' : c
    map.push(i)
  }
  return {out, map}
}

export function highlightParts(
  text: string,
  query: string,
): Array<{t: string; hit: boolean}> {
  const src = String(text || '')
  const q = normAr(query)
  if (!q) return [{t: src, hit: false}]
  const {out, map} = normMap(src)
  const ranges: Array<[number, number]> = []
  for (const tok of q.split(' ').filter(Boolean)) {
    let from = 0
    while (from < out.length) {
      const i = out.indexOf(tok, from)
      if (i < 0) break
      ranges.push([map[i], map[i + tok.length - 1] + 1])
      from = i + tok.length
    }
  }
  if (!ranges.length) return [{t: src, hit: false}]
  ranges.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else merged.push([r[0], r[1]])
  }
  const parts: Array<{t: string; hit: boolean}> = []
  let cur = 0
  for (const [s, e] of merged) {
    if (s > cur) parts.push({t: src.slice(cur, s), hit: false})
    parts.push({t: src.slice(s, e), hit: true})
    cur = e
  }
  if (cur < src.length) parts.push({t: src.slice(cur), hit: false})
  return parts
}
