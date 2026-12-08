/**
 * story-api — خادم معزول لشاشتي «التوافقات» و«المخططات».
 *
 * قوانين الوصول مطابقة لفون إكس:
 *  - كل شيء بالأيام: صفر يوم متبقٍّ = لا تصفح، ويُعاد السبب (402).
 *  - المالك يفتح دائماً (مفتاح STORY_OWNER_KEY).
 *  - قفل المالك لكل قسم يُحترم.
 *  - حصص يومية للتوافقات وفتح المخططات (429 مع السبب).
 *  - كل طلب يحتاج جلسة AT Protocol صالحة + اشتراكاً فعّالاً.
 *  - لا روابط عامة للملفات: تُقدَّم من R2 عبر العامل فقط بعد التحقق والحصة.
 */
interface Env {
  STORY_DB: D1Database
  STORY_SCHEMATICS: R2Bucket
  STORY_QUOTA: KVNamespace
  STORY_OWNER_KEY: string
  AUTO_TRIAL_DAYS: string
}

const DAY = 86_400_000

// فهرس المخططات يخزّن المسار بعد `clean/` (المكتبة المنزوعة الشعار). قراءة R2
// تُعيد البادئة كي يعمل مع الروابط القديمة التي تحملها أصلاً.
const r2Key = (k: string) => (k.startsWith('clean/') ? k : `clean/${k}`)

function fileExt(k: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(k)
  return (m ? m[1] : '').toLowerCase()
}

function contentTypeOf(k: string): string {
  const e = fileExt(k)
  if (e === 'pdf') return 'application/pdf'
  if (e === 'png') return 'image/png'
  if (e === 'jpg' || e === 'jpeg') return 'image/jpeg'
  if (e === 'webp') return 'image/webp'
  if (e === 'gif') return 'image/gif'
  return 'application/octet-stream'
}

const BRAND_LABELS: Record<string, string> = {
  xiaomi: 'Xiaomi',
  realme: 'Realme',
  huawei: 'Huawei',
  samsung: 'Samsung',
  infinix: 'Infinix',
  google: 'Google',
  itel: 'Itel',
  meizu: 'Meizu',
  motorola: 'Motorola',
  nokia: 'Nokia',
  one_plus: 'OnePlus',
  reno: 'Reno',
  sony: 'Sony',
  vivo: 'Vivo',
  zte: 'ZTE',
  redmi: 'Redmi',
  poco: 'Poco',
  oppo: 'Oppo',
  tecno: 'Tecno',
  honor: 'Honor',
  apple: 'Apple',
  iphone: 'iPhone',
}

const BRAND_MEMBERS: Record<string, string[]> = {
  xiaomi: ['Redmi', 'Poco'],
  infinix: ['Tecno'],
}

function brandKey(file: string): string {
  return String(file || '')
    .replace(/^\d+/, '')
    .replace(/\.json$/i, '')
    .toLowerCase()
}

class HttpError extends Error {
  status: number
  extra: Record<string, unknown>
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

const CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type,x-did,x-owner-key',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {'content-type': 'application/json; charset=utf-8', ...CORS},
  })
}

function daysLeft(expiresAt: number): number {
  if (!expiresAt || expiresAt <= 0) return 0
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / DAY))
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function resolvePds(did: string): Promise<string | null> {
  try {
    let url: string
    if (did.startsWith('did:plc:')) url = `https://plc.directory/${did}`
    else if (did.startsWith('did:web:')) {
      const host = decodeURIComponent(did.slice(8)).replace(/:/g, '/')
      url = `https://${host}/.well-known/did.json`
    } else return null
    const r = await fetch(url, {headers: {accept: 'application/json'}})
    if (!r.ok) return null
    const doc = (await r.json()) as {
      service?: Array<{id?: string; type?: string; serviceEndpoint?: string}>
    }
    const svc = (doc.service || []).find(
      s => s.id === '#atproto_pds' || s.type === 'AtprotoPersonalDataServer',
    )
    return typeof svc?.serviceEndpoint === 'string' ? svc.serviceEndpoint : null
  } catch {
    return null
  }
}

async function verifySession(
  did: string,
  jwt: string,
): Promise<{did: string; handle: string} | null> {
  if (!did || !jwt) return null
  const pds = await resolvePds(did)
  if (!pds) return null
  try {
    const r = await fetch(`${pds.replace(/\/$/, '')}/xrpc/com.atproto.server.getSession`, {
      headers: {authorization: `Bearer ${jwt}`},
    })
    if (!r.ok) return null
    const d = (await r.json()) as {did?: string; handle?: string}
    if (d?.did !== did) return null
    return {did, handle: String(d.handle || '')}
  } catch {
    return null
  }
}

async function cachedVerify(env: Env, did: string, jwt: string) {
  const h = await sha256(jwt)
  const k = `sess:${did}:${h}`
  const cached = await env.STORY_QUOTA.get(k)
  if (cached) {
    try {
      return JSON.parse(cached) as {did: string; handle: string}
    } catch {
      /* ignore */
    }
  }
  const v = await verifySession(did, jwt)
  if (v) await env.STORY_QUOTA.put(k, JSON.stringify(v), {expirationTtl: 300})
  return v
}

function authHeaders(req: Request) {
  const did = String(req.headers.get('x-did') || '')
  const auth = String(req.headers.get('authorization') || '')
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  return {did, jwt}
}

async function rateLimit(env: Env, key: string, limit: number, windowSec: number) {
  const bucket = Math.floor(Date.now() / (windowSec * 1000))
  const k = `rl:${key}:${bucket}`
  const n = parseInt((await env.STORY_QUOTA.get(k)) || '0', 10) + 1
  await env.STORY_QUOTA.put(k, String(n), {expirationTtl: windowSec * 2})
  if (n > limit) throw new HttpError(429, 'طلبات كثيرة — حاول بعد قليل', {retry_after: windowSec})
}

interface Settings {
  compatPerDay: number
  schemPerDay: number
  trialDays: number
  compatLocked: boolean
  schematicsLocked: boolean
  freeAccess: boolean
  ownerDids: string[]
}

async function getSettings(env: Env): Promise<Settings> {
  const row = await env.STORY_DB.prepare("SELECT json FROM story_settings WHERE id='main'").first<{
    json: string
  }>()
  const s = row ? (JSON.parse(row.json) as Record<string, unknown>) : {}
  return {
    compatPerDay: Number(s.compatPerDay ?? 0),
    schemPerDay: Number(s.schemPerDay ?? 0),
    trialDays: Number(s.trialDays ?? Number(env.AUTO_TRIAL_DAYS || 7)),
    compatLocked: !!s.compatLocked,
    schematicsLocked: !!s.schematicsLocked,
    freeAccess: !!s.freeAccess,
    ownerDids: Array.isArray(s.ownerDids) ? (s.ownerDids as unknown[]).map(String) : [],
  }
}

interface UserRow {
  did: string
  handle: string
  plan: string | null
  expires_at: number
  created_at: number
  updated_at: number
}

async function userRow(env: Env, did: string) {
  return env.STORY_DB.prepare('SELECT * FROM story_users WHERE did=?').bind(did).first<UserRow>()
}

async function ensureUser(env: Env, did: string, handle: string, trialDays: number) {
  const now = Date.now()
  const exp = trialDays > 0 ? now + trialDays * DAY : now
  await env.STORY_DB.prepare(
    'INSERT OR IGNORE INTO story_users (did,handle,plan,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,?)',
  )
    .bind(did, handle, trialDays > 0 ? 'trial' : null, exp, now, now)
    .run()
  return (await userRow(env, did)) as UserRow
}

function subInfo(user: UserRow | null) {
  const exp = Number(user?.expires_at || 0)
  const days = daysLeft(exp)
  const active = days > 0
  return {
    plan: user?.plan || null,
    expires_at: exp,
    days_left: days,
    active,
    reason: active ? '' : 'انتهى الاشتراك — المتبقي 0 يوم',
  }
}

async function requireActive(req: Request, env: Env) {
  const {did, jwt} = authHeaders(req)
  const v = await cachedVerify(env, did, jwt)
  if (!v) throw new HttpError(401, 'جلسة غير صالحة')
  const settings = await getSettings(env)
  let user = await userRow(env, did)
  if (!user) user = await ensureUser(env, did, v.handle, settings.trialDays)
  const info = subInfo(user)
  if (!info.active) throw new HttpError(402, info.reason, {days_left: 0, subscription: info})
  return {did, handle: v.handle, user, settings, info}
}

async function consumeQuota(
  env: Env,
  did: string,
  field: 'compat_searches' | 'schem_opens',
  limit: number,
) {
  if (limit <= 0) return
  const day = new Date().toISOString().slice(0, 10)
  await env.STORY_DB.prepare('INSERT OR IGNORE INTO story_quota (did,day) VALUES (?,?)')
    .bind(did, day)
    .run()
  const res = await env.STORY_DB.prepare(
    `UPDATE story_quota SET ${field} = ${field} + 1 WHERE did=? AND day=? AND ${field} + 1 <= ?`,
  )
    .bind(did, day, limit)
    .run()
  if (!res.meta.changes) throw new HttpError(429, 'نفدت الحصة اليومية', {limit})
}

const normalize = (s: string) =>
  String(s)
    .replace(/\u200b/g, '')
    .replace(/[\u200e\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^(model|موديل)\s*:\s*/i, '')
    .trim()
    .toLowerCase()
const squash = (s: string) => normalize(s).replace(/[\s\-_/\\.,+()]+/g, '')

function scoreKey(key: string, q: string) {
  if (key === q) return 0
  if (key.startsWith(q)) return 1
  if (key.includes(' ' + q)) return 2
  if (key.includes(q)) return 3
  return 99
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env)
    } catch (e) {
      if (e instanceof HttpError) return json({ok: false, error: e.message, ...e.extra}, e.status)
      return json({ok: false, error: 'خطأ داخلي'}, 500)
    }
  },
}

async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url)
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: CORS})
  if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'طريقة غير مسموحة')

  const path = url.pathname
  const ip = req.headers.get('cf-connecting-ip') || 'unknown'
  await rateLimit(env, `ip:${ip}`, 90, 60)

  if (path === '/health') return json({ok: true, service: 'story-api'})

  if (path === '/v1/install' && req.method === 'POST') {
    await rateLimit(env, `install:${ip}`, 10, 60)
    const body = (await req.json().catch(() => ({}))) as {
      installId?: string
      platform?: string
      did?: string
    }
    const id = String(body.installId || '').trim()
    if (id.length < 8 || id.length > 128) throw new HttpError(400, 'معرّف التثبيت مطلوب')
    const now = Date.now()
    await env.STORY_DB.prepare(
      'INSERT INTO story_installs (install_id,did,platform,created_at,last_seen) VALUES (?,?,?,?,?) ON CONFLICT(install_id) DO UPDATE SET did=COALESCE(excluded.did, story_installs.did), platform=COALESCE(excluded.platform, story_installs.platform), last_seen=excluded.last_seen',
    )
      .bind(id, body.did || null, body.platform || '', now, now)
      .run()
    return json({ok: true})
  }

  if (path === '/v1/xapp/session' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as {did?: string; accessJwt?: string}
    const v = await verifySession(String(body.did || ''), String(body.accessJwt || ''))
    if (!v) throw new HttpError(401, 'جلسة غير صالحة')
    const settings = await getSettings(env)
    let user = await userRow(env, v.did)
    if (!user) user = await ensureUser(env, v.did, v.handle, settings.trialDays)
    else if (user.handle !== v.handle) {
      await env.STORY_DB.prepare('UPDATE story_users SET handle=?, updated_at=? WHERE did=?')
        .bind(v.handle, Date.now(), v.did)
        .run()
      user = {...user, handle: v.handle}
    }
    const keyOk =
      !!env.STORY_OWNER_KEY &&
      String(req.headers.get('x-owner-key') || '') === env.STORY_OWNER_KEY
    return json({
      ok: true,
      did: v.did,
      handle: v.handle,
      is_owner: keyOk || settings.ownerDids.includes(v.did),
      subscription: subInfo(user),
    })
  }

  if (path === '/v1/xapp/subscription') {
    const {did, jwt} = authHeaders(req)
    const v = await cachedVerify(env, did, jwt)
    if (!v) throw new HttpError(401, 'جلسة غير صالحة')
    const settings = await getSettings(env)
    let user = await userRow(env, did)
    if (!user) user = await ensureUser(env, did, v.handle, settings.trialDays)
    else if (user.handle !== v.handle) {
      await env.STORY_DB.prepare('UPDATE story_users SET handle=?, updated_at=? WHERE did=?')
        .bind(v.handle, Date.now(), did)
        .run()
      user = {...user, handle: v.handle}
    }
    const keyOk =
      !!env.STORY_OWNER_KEY &&
      String(req.headers.get('x-owner-key') || '') === env.STORY_OWNER_KEY
    return json({
      ok: true,
      did,
      is_owner: keyOk || settings.ownerDids.includes(did),
      subscription: subInfo(user),
    })
  }

  if (path.startsWith('/v1/owner/')) return handleOwner(req, env, path, url)

  if (path === '/v1/file-token' && req.method === 'POST') {
    const {did, settings} = await requireActive(req, env)
    if (settings.schematicsLocked) throw new HttpError(403, 'المخططات مقفلة من المالك')
    const body = (await req.json().catch(() => ({}))) as {key?: string}
    const key = String(body.key || '')
    if (!key || key.includes('..')) throw new HttpError(400, 'مسار غير صالح')
    await rateLimit(env, `filetok:${did}`, 30, 60)
    await consumeQuota(env, did, 'schem_opens', settings.schemPerDay)
    const token = crypto.randomUUID().replace(/-/g, '')
    const exp = Date.now() + 60_000
    await env.STORY_QUOTA.put(`filetok:${token}`, JSON.stringify({did, key, exp}), {
      expirationTtl: 120,
    })
    await env.STORY_DB.prepare('INSERT INTO story_schem_log (did,key,ts) VALUES (?,?,?)')
      .bind(did, key, Date.now())
      .run()
    return json({
      ok: true,
      url: `/v1/f/${token}`,
      ext: fileExt(key),
      expires_in: 60,
    })
  }

  if (path === '/v1/brands') {
    const {settings} = await requireActive(req, env)
    if (settings.compatLocked) throw new HttpError(403, 'التوافقات مقفلة من المالك')
    const {results} = await env.STORY_DB.prepare(
      'SELECT id,label,file,records FROM story_brands ORDER BY records DESC',
    ).all<{id: string; label: string; file: string; records: number}>()
    const brands = (results || []).map(r => {
      const key = brandKey(r.file)
      return {
        ...r,
        key,
        name: BRAND_LABELS[key] || key,
        members: BRAND_MEMBERS[key] || [],
      }
    })
    return json({ok: true, brands})
  }

  if (path === '/v1/compat') {
    const {did, settings} = await requireActive(req, env)
    if (settings.compatLocked) throw new HttpError(403, 'التوافقات مقفلة من المالك')
    await rateLimit(env, `compat:${did}`, 20, 60)
    await consumeQuota(env, did, 'compat_searches', settings.compatPerDay)

    const q = (url.searchParams.get('q') || '').trim()
    const brand = (url.searchParams.get('brand') || '').trim()
    const type = (url.searchParams.get('type') || '').trim().toUpperCase()

    let sql = 'SELECT id,brand,brand_file,component_type,models,sub FROM story_compat WHERE 1=1'
    const binds: string[] = []
    if (brand) {
      sql += ' AND (brand_file=? OR brand=?)'
      binds.push(brand, brand)
    }
    if (type) {
      sql += ' AND upper(component_type)=?'
      binds.push(type)
    }
    const {results} = await env.STORY_DB.prepare(sql).bind(...binds).all<{
      id: string
      brand: string
      brand_file: string
      component_type: string
      models: string
      sub: string
    }>()

    let rows = results || []
    if (q) {
      const nq = normalize(q)
      const sq = squash(q)
      const scored: Array<[number, (typeof rows)[number]]> = []
      for (const r of rows) {
        let best = 99
        let models: string[] = []
        try {
          models = JSON.parse(r.models || '[]') as string[]
        } catch {
          models = []
        }
        for (const m of models) {
          const s1 = scoreKey(normalize(m), nq)
          if (s1 < best) best = s1
          if (sq) {
            const s2 = scoreKey(squash(m), sq)
            if (s2 < best) best = s2
          }
          if (best === 0) break
        }
        if (best < 99) scored.push([best, r])
      }
      scored.sort((a, b) => a[0] - b[0])
      rows = scored.map(x => x[1])
    }

    const out = rows.slice(0, 100).map(r => {
      let models: string[] = []
      try {
        models = JSON.parse(r.models || '[]') as string[]
      } catch {
        models = []
      }
      return {
        id: r.id,
        brand: r.brand,
        type: r.component_type,
        sub: r.sub || '',
        models: models.filter(m => m.length > 1 && !m.startsWith('model:')).slice(0, 12),
      }
    })
    return json({ok: true, total: rows.length, query: q, results: out})
  }

  if (path === '/v1/schem-brands') {
    const {settings} = await requireActive(req, env)
    if (settings.schematicsLocked) throw new HttpError(403, 'المخططات مقفلة من المالك')
    const {results} = await env.STORY_DB.prepare(
      "SELECT substr(key,1,instr(key,'/')-1) AS key, COUNT(*) AS n FROM story_schem_index WHERE instr(key,'/')>0 GROUP BY 1 ORDER BY n DESC",
    ).all<{key: string; n: number}>()
    return json({ok: true, brands: results || []})
  }

  if (path === '/v1/schematics') {
    const {did, settings} = await requireActive(req, env)
    if (settings.schematicsLocked) throw new HttpError(403, 'المخططات مقفلة من المالك')
    const q = (url.searchParams.get('q') || '').trim()
    const brand = (url.searchParams.get('brand') || '').trim()
    if (!q && !brand) throw new HttpError(400, 'اكتب حرفين على الأقل للبحث')
    if (q && q.length < 2) throw new HttpError(400, 'اكتب حرفين على الأقل للبحث')
    await rateLimit(env, `schem:${did}`, 20, 60)
    const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get('limit') || 500)))
    const offset = Math.max(0, Number(url.searchParams.get('offset') || 0))
    const where: string[] = []
    const binds: string[] = []
    if (brand) {
      where.push('key LIKE ?')
      binds.push(`${brand.replace(/[%_]/g, '')}/%`)
    }
    if (q) {
      where.push('lower(key) LIKE lower(?)')
      binds.push(`%${q.replace(/[%_]/g, '')}%`)
    }
    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : ''
    const {results} = await env.STORY_DB.prepare(
      `SELECT key AS id, size FROM story_schem_index${whereSql} ORDER BY key LIMIT ${limit} OFFSET ${offset}`,
    )
      .bind(...binds)
      .all<{id: string; size: number}>()
    const totalRow = await env.STORY_DB.prepare(
      `SELECT COUNT(*) n FROM story_schem_index${whereSql}`,
    )
      .bind(...binds)
      .first<{n: number}>()
    return json({ok: true, total: Number(totalRow?.n || 0), files: results || []})
  }

  if (path.startsWith('/v1/f/')) {
    const token = path.slice('/v1/f/'.length)
    if (!token || !/^[a-f0-9]{32}$/.test(token)) throw new HttpError(400, 'رمز غير صالح')
    const raw = await env.STORY_QUOTA.get(`filetok:${token}`)
    if (!raw) throw new HttpError(401, 'الرابط منتهٍ أو مستخدم')
    let info: {did: string; key: string; exp: number} | null = null
    try {
      info = JSON.parse(raw) as {did: string; key: string; exp: number}
    } catch {
      info = null
    }
    if (!info || info.exp < Date.now()) throw new HttpError(401, 'الرابط منتهٍ')
    const obj = await env.STORY_SCHEMATICS.get(r2Key(info.key))
    if (!obj) throw new HttpError(404, 'الملف غير موجود')
    return new Response(obj.body, {
      headers: {
        ...CORS,
        'content-type': contentTypeOf(info.key),
        'content-disposition': `inline; filename="schematic.${fileExt(info.key) || 'bin'}"`,
        'cache-control': 'no-store',
      },
    })
  }

  if (path.startsWith('/v1/file/')) {
    const key = decodeURIComponent(path.slice('/v1/file/'.length))
    if (!key || key.includes('..')) throw new HttpError(400, 'مسار غير صالح')
    const tok = url.searchParams.get('tok') || ''
    if (tok) {
      const raw = await env.STORY_QUOTA.get(`filetok:${tok}`)
      if (!raw) throw new HttpError(401, 'الرابط منتهٍ أو مستخدم')
      let info: {did: string; key: string; exp: number} | null = null
      try {
        info = JSON.parse(raw) as {did: string; key: string; exp: number}
      } catch {
        info = null
      }
      if (!info || info.key !== key || info.exp < Date.now())
        throw new HttpError(401, 'الرابط منتهٍ')
      const obj = await env.STORY_SCHEMATICS.get(r2Key(key))
      if (!obj) throw new HttpError(404, 'الملف غير موجود')
      return new Response(obj.body, {
        headers: {
          ...CORS,
          'content-type': contentTypeOf(key),
          'content-disposition': `inline; filename="schematic.${fileExt(key) || 'bin'}"`,
          'cache-control': 'no-store',
        },
      })
    }
    const {did, settings} = await requireActive(req, env)
    if (settings.schematicsLocked) throw new HttpError(403, 'المخططات مقفلة من المالك')
    await rateLimit(env, `file:${did}`, 30, 60)
    await consumeQuota(env, did, 'schem_opens', settings.schemPerDay)
    const obj = await env.STORY_SCHEMATICS.get(r2Key(key))
    if (!obj) throw new HttpError(404, 'الملف غير موجود')
    await env.STORY_DB.prepare('INSERT INTO story_schem_log (did,key,ts) VALUES (?,?,?)')
      .bind(did, key, Date.now())
      .run()
    return new Response(obj.body, {
      headers: {
        ...CORS,
        'content-type': contentTypeOf(key),
        'content-disposition': `inline; filename="schematic.${fileExt(key) || 'bin'}"`,
        'cache-control': 'no-store',
      },
    })
  }

  throw new HttpError(404, 'غير موجود')
}

async function resolveHandle(handle: string): Promise<{did: string; handle: string} | null> {
  let h = String(handle || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
  if (!h) return null
  if (!h.includes('.')) h = `${h}.bsky.social`
  try {
    const r = await fetch(
      `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(h)}`,
      {headers: {accept: 'application/json'}},
    )
    if (!r.ok) return null
    const d = (await r.json()) as {did?: string}
    if (!d?.did) return null
    return {did: d.did, handle: h}
  } catch {
    return null
  }
}

async function findUserByHandle(env: Env, handle: string) {
  const h = String(handle || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
  if (!h) return null
  const row = await env.STORY_DB.prepare(
    'SELECT * FROM story_users WHERE lower(handle)=? LIMIT 1',
  )
    .bind(h)
    .first<UserRow>()
  if (row) return row
  const resolved = await resolveHandle(h)
  if (!resolved) return null
  return (await userRow(env, resolved.did)) || null
}

async function upsertGrant(env: Env, did: string, handle: string, days: number, plan?: string) {
  const now = Date.now()
  const cur = await userRow(env, did)
  const base = Math.max(now, Number(cur?.expires_at || 0))
  const exp = days > 0 ? base + days * DAY : now
  const h = handle || cur?.handle || ''
  await env.STORY_DB.prepare(
    "INSERT INTO story_users (did,handle,plan,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(did) DO UPDATE SET handle=CASE WHEN excluded.handle <> '' THEN excluded.handle ELSE story_users.handle END, plan=excluded.plan, expires_at=excluded.expires_at, updated_at=excluded.updated_at",
  )
    .bind(did, h, plan || (days > 0 ? 'manual' : null), exp, cur?.created_at || now, now)
    .run()
  return {did, handle: h, expires_at: exp, days_left: daysLeft(exp)}
}

async function handleOwner(req: Request, env: Env, path: string, url: URL): Promise<Response> {
  const key = req.headers.get('x-owner-key') || ''
  const keyOk = !!env.STORY_OWNER_KEY && key === env.STORY_OWNER_KEY

  if (path === '/v1/owner/claim' && req.method === 'POST') {
    if (!keyOk) throw new HttpError(403, 'مفتاح المالك غير صحيح')
    const {did, jwt} = authHeaders(req)
    const v = await cachedVerify(env, did, jwt)
    if (!v) throw new HttpError(401, 'جلسة غير صالحة')
    const settings = await getSettings(env)
    if (!settings.ownerDids.includes(did)) {
      settings.ownerDids.push(did)
      await env.STORY_DB.prepare("INSERT OR REPLACE INTO story_settings (id,json) VALUES ('main',?)")
        .bind(JSON.stringify(settings))
        .run()
    }
    return json({ok: true, owner: true, did})
  }

  let owner = keyOk
  if (!owner) {
    const {did, jwt} = authHeaders(req)
    if (did && jwt) {
      const v = await cachedVerify(env, did, jwt)
      if (v) {
        const s = await getSettings(env)
        owner = s.ownerDids.includes(did)
      }
    }
  }
  if (!owner) throw new HttpError(403, 'مفتاح المالك غير صحيح')

  if (path === '/v1/owner/stats') {
    const now = Date.now()
    const today = new Date().toISOString().slice(0, 10)
    const todayStart = Date.parse(today + 'T00:00:00.000Z')
    const one = async (sql: string, ...binds: Array<string | number>) =>
      Number((await env.STORY_DB.prepare(sql).bind(...binds).first<{n: number}>())?.n || 0)
    const stats = {
      installs: await one('SELECT COUNT(*) n FROM story_installs'),
      users: await one('SELECT COUNT(*) n FROM story_users'),
      subscribers: await one('SELECT COUNT(*) n FROM story_users WHERE expires_at > ?', now),
      expired: await one(
        'SELECT COUNT(*) n FROM story_users WHERE expires_at > 0 AND expires_at <= ?',
        now,
      ),
      trial: await one(
        "SELECT COUNT(*) n FROM story_users WHERE plan='trial' AND expires_at > ?",
        now,
      ),
      today_installs: await one(
        'SELECT COUNT(*) n FROM story_installs WHERE created_at >= ?',
        todayStart,
      ),
      today_users: await one(
        'SELECT COUNT(*) n FROM story_users WHERE created_at >= ?',
        todayStart,
      ),
      compat_today: await one(
        'SELECT COALESCE(SUM(compat_searches),0) n FROM story_quota WHERE day=?',
        today,
      ),
      schem_today: await one(
        'SELECT COALESCE(SUM(schem_opens),0) n FROM story_quota WHERE day=?',
        today,
      ),
    }
    return json({ok: true, stats})
  }

  if (path === '/v1/owner/lookup') {
    const q = (url.searchParams.get('handle') || '').trim()
    if (!q) throw new HttpError(400, 'اكتب اسم المستخدم')
    const row = await findUserByHandle(env, q)
    if (row) {
      return json({
        ok: true,
        exists: true,
        did: row.did,
        handle: row.handle,
        plan: row.plan,
        expires_at: row.expires_at,
        days_left: daysLeft(Number(row.expires_at)),
      })
    }
    const resolved = await resolveHandle(q)
    if (!resolved) throw new HttpError(404, 'لا يوجد حساب بهذا الاسم')
    return json({
      ok: true,
      exists: false,
      did: resolved.did,
      handle: resolved.handle,
      plan: null,
      expires_at: 0,
      days_left: 0,
    })
  }

  if (path === '/v1/owner/grant-handle' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as {
      handle?: string
      days?: number
      plan?: string
    }
    const q = String(body.handle || '').trim()
    if (!q) throw new HttpError(400, 'اسم المستخدم مطلوب')
    const days = Math.max(0, Math.floor(Number(body.days || 0)))
    const row = await findUserByHandle(env, q)
    let did = row?.did || ''
    let handle = row?.handle || q.replace(/^@/, '').toLowerCase()
    if (!did) {
      const resolved = await resolveHandle(handle)
      if (!resolved) throw new HttpError(404, 'لا يوجد حساب بهذا الاسم')
      did = resolved.did
      handle = resolved.handle
    }
    const out = await upsertGrant(env, did, handle, days, body.plan)
    return json({ok: true, ...out})
  }

  if (path === '/v1/owner/revoke-handle' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as {handle?: string}
    const q = String(body.handle || '').trim()
    if (!q) throw new HttpError(400, 'اسم المستخدم مطلوب')
    const row = await findUserByHandle(env, q)
    if (!row) throw new HttpError(404, 'لا يوجد حساب بهذا الاسم')
    const now = Date.now()
    await env.STORY_DB.prepare('UPDATE story_users SET expires_at=?, updated_at=? WHERE did=?')
      .bind(now, now, row.did)
      .run()
    return json({ok: true, did: row.did, handle: row.handle, revoked: true, days_left: 0})
  }

  if (path === '/v1/owner/grant' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as {
      did?: string
      days?: number
      plan?: string
    }
    const did = String(body.did || '')
    if (!did.startsWith('did:')) throw new HttpError(400, 'did مطلوب')
    const days = Math.max(0, Math.floor(Number(body.days || 0)))
    const out = await upsertGrant(env, did, '', days, body.plan)
    return json({ok: true, ...out})
  }

  if (path === '/v1/owner/revoke' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as {did?: string}
    const did = String(body.did || '')
    if (!did.startsWith('did:')) throw new HttpError(400, 'did مطلوب')
    const now = Date.now()
    await env.STORY_DB.prepare('UPDATE story_users SET expires_at=?, updated_at=? WHERE did=?')
      .bind(now, now, did)
      .run()
    return json({ok: true, did, revoked: true, days_left: 0})
  }

  if (path === '/v1/owner/settings') {
    if (req.method === 'GET') return json({ok: true, settings: await getSettings(env)})
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const next = {...(await getSettings(env)), ...body}
    await env.STORY_DB.prepare("INSERT OR REPLACE INTO story_settings (id,json) VALUES ('main',?)")
      .bind(JSON.stringify(next))
      .run()
    return json({ok: true, settings: next})
  }

  throw new HttpError(404, 'غير موجود')
}
