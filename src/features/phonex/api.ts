// عميل خادم Story المستقل على Cloudflare. لا علاقة له بخادم فون إكس.
const BASE = 'https://story-api.hmzzhproxy29127.workers.dev'

export class ApiError extends Error {
  status: number
  daysLeft?: number
  constructor(message: string, status: number, daysLeft?: number) {
    super(message)
    this.status = status
    this.daysLeft = daysLeft
  }
}

export interface Subscription {
  plan: string | null
  expires_at: number
  active: boolean
  days_left?: number
  reason?: string
}

export interface SessionInfo {
  ok: boolean
  did: string
  handle: string
  is_owner?: boolean
  subscription: Subscription
}

export interface Brand {
  id: string
  label: string
  file: string
  records: number
  key?: string
  name?: string
  members?: string[]
}

export interface SchemBrand {
  key: string
  n: number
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

export interface OwnerStats {
  installs: number
  users: number
  subscribers: number
  expired: number
  trial: number
  today_installs: number
  today_users: number
  compat_today: number
  schem_today: number
}

const INSTALL_KEY = 'story_install_id'
let cachedInstallId = ''
let installPromise: Promise<string> | null = null

export function setInstallId(id: string) {
  if (id) cachedInstallId = id
}

/** معرّف التثبيت يُرسل مع كل طلب حتى يربط الخادم الاشتراك بهاتف واحد. */
async function loadInstallId(): Promise<string> {
  if (cachedInstallId) return cachedInstallId
  if (!installPromise) {
    installPromise = (async () => {
      const AsyncStorage = (
        await import('@react-native-async-storage/async-storage')
      ).default
      let id = await AsyncStorage.getItem(INSTALL_KEY)
      if (!id) {
        id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
        await AsyncStorage.setItem(INSTALL_KEY, id)
      }
      cachedInstallId = id
      return id
    })().catch(() => '')
  }
  return installPromise
}

export interface OwnerLookup {
  exists: boolean
  did: string
  handle: string
  plan: string | null
  expires_at: number
  days_left: number
}

function authHeaders(did: string, accessJwt: string): Record<string, string> {
  return {authorization: `Bearer ${accessJwt}`, 'x-did': did}
}

function ownerHeaders(did: string, accessJwt: string, ownerKey?: string): Record<string, string> {
  const h = authHeaders(did, accessJwt)
  if (ownerKey) h['x-owner-key'] = ownerKey
  return h
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const iid = await loadInstallId()
  const headers: Record<string, string> = {
    ...((init?.headers as Record<string, string> | undefined) || {}),
  }
  if (iid) headers['x-install-id'] = iid
  const res = await fetch(BASE + path, {...init, headers})
  const data = (await res.json().catch(() => ({}))) as {error?: string; days_left?: number}
  if (!res.ok) throw new ApiError(data.error || `HTTP ${res.status}`, res.status, data.days_left)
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

export async function registerInstall(
  installId: string,
  platform: string,
  did?: string,
): Promise<void> {
  try {
    await req('/v1/install', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({installId, platform, did}),
    })
  } catch {
    // عدّاد الإحصائيات لا يجب أن يعطّل التطبيق.
  }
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
  brand = '',
  offset = 0,
): Promise<{total: number; files: SchematicFile[]}> {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (brand) params.set('brand', brand)
  params.set('limit', '1000')
  if (offset > 0) params.set('offset', String(offset))
  const d = await req<{
    total: number
    files: Array<{id?: string; key?: string; size?: number}>
  }>(`/v1/schematics?${params.toString()}`, {headers: authHeaders(did, accessJwt)})
  const files = (d.files || [])
    .map(f => ({id: String(f.id ?? f.key ?? ''), size: f.size}))
    .filter(f => f.id.length > 0)
  return {total: d.total || 0, files}
}

export async function listAllSchematics(
  did: string,
  accessJwt: string,
  brand: string,
  q = '',
): Promise<{total: number; files: SchematicFile[]}> {
  const files: SchematicFile[] = []
  let total = 0
  for (let page = 0; page < 20; page++) {
    const r = await listSchematics(did, accessJwt, q, brand, files.length)
    total = r.total
    files.push(...r.files)
    if (r.files.length === 0 || files.length >= total) break
  }
  return {total, files}
}

export async function listSchemBrands(
  did: string,
  accessJwt: string,
): Promise<SchemBrand[]> {
  const d = await req<{brands: SchemBrand[]}>('/v1/schem-brands', {
    headers: authHeaders(did, accessJwt),
  })
  return d.brands || []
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

export async function getFileToken(
  did: string,
  accessJwt: string,
  key: string,
): Promise<{url: string; ext: string; expires_in: number}> {
  const d = await req<{url: string; ext?: string; expires_in: number}>('/v1/file-token', {
    method: 'POST',
    headers: {...authHeaders(did, accessJwt), 'content-type': 'application/json'},
    body: JSON.stringify({key}),
  })
  return {url: BASE + d.url, ext: String(d.ext || ''), expires_in: d.expires_in}
}

export function fileUrl(id: string): string {
  return `${BASE}/v1/file/${encodeURIComponent(id)}`
}

export async function getOwnerStats(
  did: string,
  accessJwt: string,
  ownerKey?: string,
): Promise<OwnerStats> {
  const d = await req<{stats: OwnerStats}>('/v1/owner/stats', {
    headers: ownerHeaders(did, accessJwt, ownerKey),
  })
  return d.stats
}

export async function ownerLookup(
  did: string,
  accessJwt: string,
  handle: string,
  ownerKey?: string,
): Promise<OwnerLookup> {
  return req<OwnerLookup>(`/v1/owner/lookup?handle=${encodeURIComponent(handle)}`, {
    headers: ownerHeaders(did, accessJwt, ownerKey),
  })
}

export async function grantHandle(
  did: string,
  accessJwt: string,
  handle: string,
  days: number,
  ownerKey?: string,
): Promise<{did: string; handle: string; days_left: number}> {
  return req('/v1/owner/grant-handle', {
    method: 'POST',
    headers: {...ownerHeaders(did, accessJwt, ownerKey), 'content-type': 'application/json'},
    body: JSON.stringify({handle, days}),
  })
}

export async function revokeHandle(
  did: string,
  accessJwt: string,
  handle: string,
  ownerKey?: string,
): Promise<void> {
  await req('/v1/owner/revoke-handle', {
    method: 'POST',
    headers: {...ownerHeaders(did, accessJwt, ownerKey), 'content-type': 'application/json'},
    body: JSON.stringify({handle}),
  })
}

export async function claimOwner(
  did: string,
  accessJwt: string,
  ownerKey: string,
): Promise<void> {
  await req('/v1/owner/claim', {
    method: 'POST',
    headers: {...authHeaders(did, accessJwt), 'x-owner-key': ownerKey, 'content-type': 'application/json'},
    body: '{}',
  })
}
