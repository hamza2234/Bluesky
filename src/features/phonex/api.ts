// عميل خادم Story المستقل (Cloudflare). لا علاقة له بخادم فون إكس.
// العنوان يأتي من متغيّر بيئة Expo (يُضبط عند البناء)، لا يُضمَّن سرّ هنا.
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

export interface SchematicFile {
  id: string
  size?: number
  uploaded?: string
}

export interface CompatResult {
  id?: string
  title?: string
  subtitle?: string
}

function ensureBase(): string {
  if (!BASE) {
    throw new Error('EXPO_PUBLIC_PHONEX_API غير مضبوط')
  }
  return BASE
}

function authHeaders(did: string, accessJwt: string): Record<string, string> {
  return {authorization: `Bearer ${accessJwt}`, 'x-did': did}
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ensureBase() + path, init)
  const data: any = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data && data.error) || `HTTP ${res.status}`)
  }
  return data as T
}

/** يتحقّق الخادم من جلسة AT Protocol ويعيد حالة الاشتراك لهذا الـDID. */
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

export async function listSchematics(did: string, accessJwt: string): Promise<SchematicFile[]> {
  const d = await req<{files: SchematicFile[]}>('/v1/schematics', {
    headers: authHeaders(did, accessJwt),
  })
  return d.files || []
}

export async function searchCompat(did: string, accessJwt: string, q: string): Promise<CompatResult[]> {
  const d = await req<{results: CompatResult[]}>(
    `/v1/compat?q=${encodeURIComponent(q)}`,
    {headers: authHeaders(did, accessJwt)},
  )
  return d.results || []
}

export function fileUrl(id: string): string {
  return `${BASE}/v1/file/${encodeURIComponent(id)}`
}
