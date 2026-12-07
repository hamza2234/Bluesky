// story-api — خادم مستقل تمامًا لتطبيق Story/Phone X.
// عزل تام: موارد وأسرار جديدة (story-*). لا يقرأ/يكتب أي مورد من فون إكس.
//
// الهوية: جلسة AT Protocol الحقيقية للمستخدم (DID + accessJwt).
// الخادم يتحقّق منها عبر PDS الخاص بالمستخدم (com.atproto.server.getSession)
// ولا يثق بالعميل. الاشتراك يُخزَّن مفتاحه DID في story-db.
// البوابة على مسارات المحتوى فقط (المخططات)، لا على تسجيل الدخول.

interface Env {
  STORY_DB: D1Database
  STORY_SCHEMATICS: R2Bucket
  STORY_MEDIA: R2Bucket
  STORY_QUOTA: KVNamespace
  STORY_OWNER_KEY: string
  AUTO_TRIAL_DAYS: string
}

const DAY = 86_400_000
const CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers':
    'authorization,content-type,x-did,x-owner-key',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {'content-type': 'application/json; charset=utf-8', ...CORS},
  })
}
function err(status: number, message: string): Response {
  return json({ok: false, error: message, status}, status)
}

async function rateLimit(
  env: Env,
  request: Request,
  bucket: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown'
  const slot = Math.floor(Date.now() / (windowSec * 1000))
  const key = `rl:${bucket}:${ip}:${slot}`
  try {
    const cur = Number((await env.STORY_QUOTA.get(key)) || '0') + 1
    await env.STORY_QUOTA.put(key, String(cur), {expirationTtl: windowSec * 2})
    return cur <= limit
  } catch {
    return true
  }
}

async function resolvePds(did: string): Promise<string | null> {
  try {
    let docUrl: string
    if (did.startsWith('did:plc:')) {
      docUrl = `https://plc.directory/${did}`
    } else if (did.startsWith('did:web:')) {
      const host = decodeURIComponent(did.slice('did:web:'.length)).replace(
        /:/g,
        '/',
      )
      docUrl = `https://${host}/.well-known/did.json`
    } else {
      return null
    }
    const res = await fetch(docUrl, {headers: {accept: 'application/json'}})
    if (!res.ok) return null
    interface DidService {
      id?: string
      type?: string
      serviceEndpoint?: string
    }
    interface DidDoc {
      service?: DidService[]
    }
    const doc = (await res.json()) as DidDoc
    const svc = (doc.service || []).find(
      s => s.id === '#atproto_pds' || s.type === 'AtprotoPersonalDataServer',
    )
    return typeof svc?.serviceEndpoint === 'string' ? svc.serviceEndpoint : null
  } catch {
    return null
  }
}

interface Verified {
  did: string
  handle: string
}

async function verifySession(
  env: Env,
  did: string,
  accessJwt: string,
): Promise<Verified | null> {
  if (!did || !accessJwt) return null
  const pds = await resolvePds(did)
  if (!pds) return null
  try {
    const res = await fetch(
      `${pds.replace(/\/$/, '')}/xrpc/com.atproto.server.getSession`,
      {
        headers: {authorization: `Bearer ${accessJwt}`},
      },
    )
    if (!res.ok) return null
    interface GetSessionRes {
      did?: string
      handle?: string
    }
    const data = (await res.json()) as GetSessionRes
    if (data?.did !== did) return null
    return {did, handle: String(data.handle || '')}
  } catch {
    return null
  }
}

async function authFromHeaders(
  env: Env,
  request: Request,
): Promise<Verified | null> {
  const auth = request.headers.get('authorization') || ''
  const accessJwt = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const did = (request.headers.get('x-did') || '').trim()
  if (!accessJwt || !did) return null
  return verifySession(env, did, accessJwt)
}

async function touchUser(env: Env, v: Verified): Promise<void> {
  const now = Date.now()
  const iso = new Date(now).toISOString()
  const trialDays = Math.max(0, Math.floor(Number(env.AUTO_TRIAL_DAYS) || 0))
  const exists = await env.STORY_DB.prepare(
    'SELECT did FROM story_users WHERE did = ?1',
  )
    .bind(v.did)
    .first()
  if (!exists) {
    const exp = trialDays > 0 ? now + trialDays * DAY : 0
    await env.STORY_DB.prepare(
      'INSERT INTO story_users (did, handle, plan, expires_at, created_at, last_seen) VALUES (?1,?2,?3,?4,?5,?6)',
    )
      .bind(v.did, v.handle, trialDays > 0 ? 'trial' : null, exp, iso, iso)
      .run()
  } else {
    await env.STORY_DB.prepare(
      'UPDATE story_users SET handle = ?2, last_seen = ?3 WHERE did = ?1',
    )
      .bind(v.did, v.handle, iso)
      .run()
  }
}

interface Sub {
  plan: string | null
  expires_at: number
  active: boolean
}

async function subscriptionOf(env: Env, did: string): Promise<Sub> {
  const row = await env.STORY_DB.prepare(
    'SELECT plan, expires_at FROM story_users WHERE did = ?1',
  )
    .bind(did)
    .first<{plan: string | null; expires_at: number}>()
  const now = Date.now()
  const plan = row?.plan ?? null
  const exp = Number(row?.expires_at ?? 0)
  const active = !!plan && (exp === 0 || exp > now)
  return {plan, expires_at: exp, active}
}

async function requireActive(
  env: Env,
  request: Request,
): Promise<{v: Verified; sub: Sub} | Response> {
  const v = await authFromHeaders(env, request)
  if (!v) return err(401, 'جلسة غير صالحة — أعد تسجيل الدخول')
  const sub = await subscriptionOf(env, v.did)
  if (!sub.active) return err(402, 'انتهى الاشتراك — فعّله للمتابعة')
  return {v, sub}
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    if (request.method === 'OPTIONS')
      return new Response(null, {status: 204, headers: CORS})

    if (path === '/health') return json({ok: true, service: 'story-api'})

    // 1) مصادقة الجلسة: العميل يرسل did + accessJwt، والخادم يتحقّق عبر PDS.
    if (path === '/v1/xapp/session' && request.method === 'POST') {
      if (!(await rateLimit(env, request, 'session', 30, 60)))
        return err(429, 'طلبات كثيرة')
      const body = (await request.json().catch(() => ({}))) as {
        did?: string
        accessJwt?: string
      }
      const did = String(body.did || '').trim()
      const accessJwt = String(body.accessJwt || '').trim()
      const v = await verifySession(env, did, accessJwt)
      if (!v) return err(401, 'تعذّر التحقق من جلسة AT Protocol')
      await touchUser(env, v)
      const sub = await subscriptionOf(env, v.did)
      return json({ok: true, did: v.did, handle: v.handle, subscription: sub})
    }

    // 2) حالة الاشتراك للحساب الحالي
    if (path === '/v1/xapp/subscription' && request.method === 'GET') {
      const v = await authFromHeaders(env, request)
      if (!v) return err(401, 'جلسة غير صالحة')
      return json({
        ok: true,
        did: v.did,
        subscription: await subscriptionOf(env, v.did),
      })
    }

    // 3) قائمة المخططات (محمية بالاشتراك فقط، لا بتسجيل الدخول كله)
    if (path === '/v1/schematics' && request.method === 'GET') {
      const gate = await requireActive(env, request)
      if (gate instanceof Response) return gate
      const prefix = url.searchParams.get('prefix') || 'clean/'
      const listed = await env.STORY_SCHEMATICS.list({prefix, limit: 200})
      const files = listed.objects.map(o => ({
        id: o.key,
        size: o.size,
        uploaded: o.uploaded?.toISOString?.(),
      }))
      return json({ok: true, files})
    }

    // 4) تنزيل ملف مخطط (محمي بالاشتراك)
    const fileMatch = path.match(/^\/v1\/file\/(.+)$/)
    if (fileMatch && request.method === 'GET') {
      const gate = await requireActive(env, request)
      if (gate instanceof Response) return gate
      const key = decodeURIComponent(fileMatch[1])
      if (key.includes('..')) return err(400, 'مسار غير صالح')
      const obj = await env.STORY_SCHEMATICS.get(key)
      if (!obj) return err(404, 'الملف غير موجود')
      return new Response(obj.body, {
        headers: {
          ...CORS,
          'content-type':
            obj.httpMetadata?.contentType || 'application/octet-stream',
          'cache-control': 'no-store',
        },
      })
    }

    // 5) منح/تمديد اشتراك (المالك فقط، بمفتاح مستقل)
    if (path === '/v1/owner/grant' && request.method === 'POST') {
      const key = request.headers.get('x-owner-key') || ''
      if (!env.STORY_OWNER_KEY || key !== env.STORY_OWNER_KEY)
        return err(403, 'غير مصرّح')
      const body = (await request.json().catch(() => ({}))) as {
        did?: string
        plan?: string
        days?: number
      }
      const did = String(body.did || '').trim()
      if (!did) return err(400, 'did مطلوب')
      const plan = String(body.plan || 'monthly')
      const days = Math.max(0, Math.floor(Number(body.days) || 0))
      const exp = days > 0 ? Date.now() + days * DAY : 0
      const iso = new Date().toISOString()
      await env.STORY_DB.prepare(
        `INSERT INTO story_users (did, handle, plan, expires_at, created_at, last_seen)
         VALUES (?1, '', ?2, ?3, ?4, ?4)
         ON CONFLICT(did) DO UPDATE SET plan = ?2, expires_at = ?3`,
      )
        .bind(did, plan, exp, iso)
        .run()
      return json({ok: true, did, plan, expires_at: exp})
    }

    // 6) بحث التوافقات (محمي بالاشتراك) — من جدول D1 المستقل.
    if (path === '/v1/compat' && request.method === 'GET') {
      const gate = await requireActive(env, request)
      if (gate instanceof Response) return gate
      const q = (url.searchParams.get('q') || '').trim()
      if (!q) return json({ok: true, query: q, results: []})
      const like = `%${q}%`
      const {results} = await env.STORY_DB.prepare(
        `SELECT id, title, subtitle FROM story_compat
         WHERE title LIKE ?1 OR subtitle LIKE ?1 OR keywords LIKE ?1
         ORDER BY title LIMIT 50`,
      )
        .bind(like)
        .all<{id: number; title: string; subtitle: string}>()
      return json({
        ok: true,
        query: q,
        results: (results || []).map(r => ({
          id: String(r.id),
          title: r.title,
          subtitle: r.subtitle,
        })),
      })
    }

    return err(404, 'not found')
  },
}
