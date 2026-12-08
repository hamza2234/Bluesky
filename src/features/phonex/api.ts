// عميل خادم Story المستقل. لا علاقة له بخادم فون إكس.
const BASE = (process.env.EXPO_PUBLIC_PHONEX_API || '').replace(/\/+$/, '')

export interface Subscription {
  plan: string | null
  expires_at: number
  active: boolean
}

export interface SessionInfo {
  ok: boolean
  did: string
  handle: string
  subscription: Subscription
}

export interface Brand {
  id: string
  label: string
  file: string
  records: number
}

export interface CompatResult {
  id: string
  brand: string
  type: string
  sub?: string
  models: string[]
}

export interface SchematicFile {
  id: string
  size?: number
}

function ensureBase(): string {
  if (!BASE) throw new Error('EXPO_PUBLIC_PHONEX_API غير مضبوط')
  return BASE
}

function authHeaders(did: string, accessJwt: string): Record<string, string> {
  return {authorization: `Bearer ${accessJwt}`, 'x-did': did}
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ensureBase() + path, init)
  const data = (await res.json().catch(() => ({}))) as {error?: string}
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data as T
}

export function verifySession(did: string, accessJwt: string): Promise<SessionInfo> {
  return req<SessionInfo>('/v1/xapp/session', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({did, accessJwt}),
  })
}

export async function getSubscription(did: string, accessJwt: string): Promise<Subscription> {
  const d = await req<{subscription: Subscription}>('/v1/xapp/subscription', {
    headers: authHeaders(did, accessJwt),
  })
  return d.subscription
}

export async function listBrands(did: string, accessJwt: string): Promise<Brand[]> {
  const d = await req<{brands: Brand[]}>('/v1/brands', {
    headers: authHeaders(did, accessJwt),
  })
  return d.brands || []
}

export async function listSchematics(
  did: string,
  accessJwt: string,
  q = '',
): Promise<{total: number; files: SchematicFile[]}> {
  const path = q ? `/v1/schematics?q=${encodeURIComponent(q)}` : '/v1/schematics'
  const d = await req<{total: number; files: SchematicFile[]}>(path, {
    headers: authHeaders(did, accessJwt),
  })
  return {total: d.total || 0, files: d.files || []}
}

export async function searchCompat(
  did: string,
  accessJwt: string,
  q: string,
  brand = '',
  type = '',
): Promise<{total: number; results: CompatResult[]}> {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (brand) params.set('brand', brand)
  if (type) params.set('type', type)
  const d = await req<{total: number; results: CompatResult[]}>(
    `/v1/compat?${params.toString()}`,
    {headers: authHeaders(did, accessJwt)},
  )
  return {total: d.total || 0, results: d.results || []}
}

export function fileUrl(id: string): string {
  return `${BASE}/v1/file/${encodeURIComponent(id)}`
}
