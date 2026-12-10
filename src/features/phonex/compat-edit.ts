/**
 * قواعد تحرير صفوف التوافقات كما يراها المالك.
 *
 * الفصل بسطر لا بفاصلة: الفاصلة قد تكون جزءًا من اسم الموديل نفسه. والدمج
 * يمنع تكرار الموديل نفسه بصيغ مختلفة («Note 8» و«note-8»).
 */

export function splitModelLines(text: string): string[] {
  return text
    .split(/[\n\r]+/)
    .map(s => s.trim())
    .filter(Boolean)
}

export function normalizeModel(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s\-_]+/g, '')
}

export function mergeModels(existing: string[], add: string[]): string[] {
  const out = [...existing]
  const seen = new Set(existing.map(normalizeModel))
  for (const raw of add) {
    const m = String(raw || '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!m) continue
    const k = normalizeModel(m)
    if (!k || seen.has(k)) continue
    seen.add(k)
    out.push(m)
  }
  return out
}

export function removeModel(list: string[], model: string): string[] {
  const k = normalizeModel(model)
  return list.filter(m => normalizeModel(m) !== k)
}

export function modelLines(list: string[]): string {
  return list.join('\n')
}
