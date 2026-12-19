import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { streamSSE } from 'hono/streaming'
import { execFile } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { registry, resolve, request, model, modelId, runChat } from './runtime.mjs'
import { violations } from './guard.mjs'
import { scrub } from '../src/privacy.mjs'
import { product } from '../src/products.mjs'
import {
  signedInFor,
  extractToken,
  loginUser,
  registerUser,
  getSessionUser,
  bindUserApp,
  logoutSession,
  validateRedirectUrl,
  createAuthCode,
  exchangeAuthCode,
} from './auth.mjs'
import {
  subscribeTopic,
  getLiveState,
  createLiveOrder,
  performLiveAction,
  resetLiveState,
} from './tuntun-live.mjs'
const lock = process.env.SAIG_LOCK_AGENT || (registry.size === 1 ? [...registry.keys()][0] : '')
if (lock && !resolve(lock)) throw Error('未知智能体')
const only = resolve(lock)?.m.orderNo
const allowed = (n) => registry.has(n) && (!only || n === only)
function worker(cmd, args, data) {
  return new Promise((ok, no) => {
    const p = execFile(
      cmd,
      args,
      {
        timeout: 25000,
        maxBuffer: 2e6,
        env: { PATH: process.env.PATH, LANG: 'en_US.UTF-8', OMP_THREAD_LIMIT: '2' },
      },
      (e, out) => (e ? no(e) : ok(out)),
    )
    p.stdin.on('error', () => {})
    p.stdin.end(data)
  })
}
const app = new Hono()
import { mountEvidence } from './tuntun-evidence.mjs'
function isTrustedCrossOrigin(origin, allowedSuffix) {
  if (!origin) return false
  try {
    const u = new URL(origin)
    const h = u.hostname.toLowerCase()
    if (h === '127.0.0.1' || h === 'localhost') return true
    const suffix = (allowedSuffix || 'citygenius.top').toLowerCase()
    return h === suffix || h.endsWith('.' + suffix)
  } catch {
    return false
  }
}

function applyTrustedCors(c, origin) {
  if (!origin) return
  c.header('Access-Control-Allow-Origin', origin)
  c.header('Access-Control-Allow-Credentials', 'true')
  c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  c.header('Vary', 'Origin')
}

app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin'),
    host = c.req.header('Host'),
    allowedSuffix = process.env.SAIG_PUBLIC_DOMAIN || ''
  const isLocalHost = !host || /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)
  const isAllowedPublic = Boolean(allowedSuffix && host && (host === allowedSuffix || host.endsWith('.' + allowedSuffix)))
  const path = c.req.path
  const allowCross =
    path.startsWith('/api/auth/') ||
    path.startsWith('/api/tuntun/') ||
    path === '/api/stream'
  const originOk =
    !origin ||
    origin === 'http://' + host ||
    origin === 'https://' + host ||
    (allowCross && isTrustedCrossOrigin(origin, allowedSuffix))
  if ((!isLocalHost && !isAllowedPublic) || !originOk)
    return c.json({ message: '只允许授权域名或本机访问' }, 403)
  if (allowCross && origin) applyTrustedCors(c, origin)
  if (c.req.method === 'OPTIONS' && allowCross) return c.body(null, 204)
  if (
    c.req.method === 'POST' &&
    !/^(application\/json|image\/(png|jpeg|webp))\b/.test(c.req.header('content-type') || '')
  )
    return c.json({ message: '不支持的格式' }, 415)
  c.header('Cache-Control', 'no-store')
  await next()
})
app.use(
  '/api/*',
  bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => c.json({ message: '单次导入不能超过 8 MB' }, 413) }),
)
app.onError((e, c) => c.json({ message: '输入无法处理，请检查格式后重试。' }, 400))
function health(c) {
  let configured = true
  try {
    model()
  } catch {
    configured = false
  }
  return c.json({
    ok: true,
    service: 'agent-hub',
    model: modelId,
    configured,
    lock: only || null,
    agents: [...registry.values()].filter((a) => allowed(a.m.orderNo)).map((a) => a.m),
  })
}
app.get('/api/health', health)
app.get('/api/hub/health', health)
function setAuthCookie(c, token) {
  const secure = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.req.header('Host') || '') ? '' : '; Secure'
  c.header('Set-Cookie', 'hub_sid=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (token ? 2592000 : 0) + secure)
}
app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const res = loginUser(body)
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  setAuthCookie(c, res.token)
  return c.json({ ok: true, user: res.user, token: res.token })
})
app.post('/api/auth/register', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const res = registerUser(body)
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  setAuthCookie(c, res.token)
  return c.json({ ok: true, user: res.user, token: res.token }, 201)
})
app.get('/api/auth/me', (c) => {
  const user = getSessionUser(extractToken(c))
  return c.json({ ok: true, authenticated: Boolean(user), user })
})
app.post('/api/auth/bind', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const res = bindUserApp(extractToken(c), body)
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  return c.json({ ok: true, user: res.user })
})
app.post('/api/auth/logout', (c) => {
  logoutSession(extractToken(c))
  setAuthCookie(c, '')
  return c.json({ ok: true })
})
app.post('/api/auth/authorize', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const res = createAuthCode(extractToken(c), {
    appId: body.app || body.appId || 'hub-platform',
    redirect: body.redirect || '',
  })
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  return c.json({ ok: true, code: res.code, redirectUrl: res.redirectUrl, user: res.user })
})
async function handleTokenExchange(c) {
  const origin = c.req.header('Origin')
  const allowedSuffix = process.env.SAIG_PUBLIC_DOMAIN || ''
  if (origin && !isTrustedCrossOrigin(origin, allowedSuffix)) return c.json({ message: '不允许的来源' }, 403)
  if (origin) applyTrustedCors(c, origin)
  c.header('Cache-Control', 'no-store')
  const body = await c.req.json().catch(() => ({}))
  const res = exchangeAuthCode(body.code, body.app || body.appId || '')
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  if (origin && new URL(origin).host === c.req.header('Host')) setAuthCookie(c, res.token)
  return c.json({ ok: true, token: res.token, user: res.user, app: res.app })
}
app.options('/auth/token', (c) => {
  const origin = c.req.header('Origin')
  if (origin && isTrustedCrossOrigin(origin, process.env.SAIG_PUBLIC_DOMAIN || '')) applyTrustedCors(c, origin)
  return c.body(null, 204)
})
app.post('/auth/token', handleTokenExchange)
app.post('/api/auth/token', handleTokenExchange)

// 统一实时 SSE 推送通道与 #11 豚豚互助共享实时状态 API（Web 双端 & 原生 Android App 共用）
app.get('/api/stream', (c) => {
  const topic = c.req.query('topic') || 'tuntun'
  if (!['tuntun', 'tuntun:11', '11', 'all'].includes(topic)) return c.json({ message: '未知订阅主题' }, 400)
  c.header('Cache-Control', 'no-cache, no-store')
  c.header('X-Accel-Buffering', 'no')
  return streamSSE(c, async (s) => {
    let closed = false
    const send = async (event, data) => {
      if (closed || s.aborted) return
      try {
        await s.writeSSE({ event, data: JSON.stringify(data) })
      } catch {
        closed = true
      }
    }
    const unsub = subscribeTopic(topic, (event, payload) => {
      void send(event, payload)
    })
    s.onAbort(() => {
      closed = true
      unsub()
    })
    await send('snapshot', getLiveState())
    while (!closed && !s.aborted) {
      await s.sleep(20000)
      if (!s.aborted) getLiveState()
      if (closed || s.aborted) break
      await send('ping', { ts: Date.now(), topic })
    }
    unsub()
  })
})
mountEvidence(app)
app.get('/api/tuntun/state', (c) => c.json(getLiveState()))
app.post('/api/tuntun/orders', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const user = signedInFor(c, '11')
  const res = createLiveOrder(body, user)
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  return c.json(res, res.status)
})
app.post('/api/tuntun/orders/:id/action', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const user = signedInFor(c, '11')
  if (body.action === 'evidence') return c.json({message:'请先上传凭证'},400)
  const res = performLiveAction(c.req.param('id'), body, user)
  if (!res.ok) return c.json({ ok: false, message: res.message }, res.status)
  return c.json(res, res.status)
})
app.post('/api/tuntun/reset', (c) => {
  const user = signedInFor(c, '11')
  if (!user || user.rosterId !== 0) return c.json({ message: '无权重置订单' }, 403)
  return c.json(resetLiveState(user))
})
async function chat(c) {
  const a = resolve(c.req.param('id') || '19')
  if (!a || !allowed(a.m.orderNo)) return c.json({ message: '未开放此应用' }, 404)
  let rawBody
  try {
    rawBody = await c.req.json()
  } catch {
    return c.json({ message: '输入无法处理，请检查格式后重试。' }, 400)
  }
  const parsed = request.safeParse(rawBody)
  if (!parsed.success) return c.json({ message: '请检查消息长度和附件内容。' }, 400)
  let llm
  try {
    llm = model()
  } catch (e) {
    return c.json({ code: e.code, message: e.message }, e.status)
  }
  return streamSSE(c, async (s) => {
    const ctrl = new AbortController(),
      deadline = AbortSignal.timeout(75000)
    s.onAbort(() => ctrl.abort())
    const send = async (event, data) => {
      if (ctrl.signal.aborted || s.aborted) return
      await s.writeSSE({ event, data: JSON.stringify(data) })
    }
    try {
      await runChat(a, parsed.data, send, llm, AbortSignal.any([ctrl.signal, deadline]))
    } catch (e) {
      if (ctrl.signal.aborted || s.aborted) return
      const isRateLimit = e?.statusCode === 429
      const code = deadline.aborted
        ? 'upstream_timeout'
        : e?.code === 'compliance_blocked'
          ? e.code
          : isRateLimit
            ? 'upstream_rate_limited'
            : 'upstream_http_error'
      await send('orb_state', { phase: 'error', look: 'working', label: '未完成' })
      await send('error', {
        code,
        message:
          code === 'compliance_blocked'
            ? '内容未通过检查，请手动调整。'
            : deadline.aborted
              ? '等待超过 75 秒，请重试。'
              : isRateLimit
                ? '当前模型请求较繁忙（429），请稍后重试。'
                : '模型暂时无法生成，请重试。',
        retryable: true,
      })
    } finally {
      ctrl.abort()
    }
  })
}
app.post('/api/hub/agents/:id/chat', chat)
let scanning = false
app.post('/api/hub/ocr', async (c) => {
  if (scanning) return c.json({ message: '正在识别另一张图片' }, 429)
  scanning = true
  try {
    const b = Buffer.from(await c.req.arrayBuffer())
    if (!/^(89504e470d0a1a0a|ffd8ff|52494646)/.test(b.toString('hex', 0, 8))) throw Error()
    const text = scrub(
      (await worker('tesseract', ['stdin', 'stdout', '-l', 'chi_sim+eng', '--psm', '6'], b))
        .trim()
        .replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g, ''),
    )
    if (!text) throw Error()
    return c.json({ text })
  } catch {
    return c.json({ message: '本机识别失败，请检查中文识别包或粘贴文字。' }, 422)
  } finally {
    scanning = false
  }
})
app.post('/api/hub/check', async (c) => {
  const body = await c.req.json()
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.text !== 'string' || body.text.length > 20000)
    return c.json({ message: '输入无法处理，请检查格式后重试。' }, 400)
  const orderNo = typeof body.orderNo === 'string' ? body.orderNo : ''
  return c.json({ hits: violations(body.text, orderNo) })
})
app.all('/api/*', (c) => c.json({ message: '没有此接口' }, 404))
app.get('/', c => c.redirect('/studio?agent=11&order=16'))
app.use('*', serveStatic({ root: './dist' }))
app.get('/studio', serveStatic({ path: './dist/index.html' }))
app.get('/deliverable', serveStatic({ path: './dist/index.html' }))
function loginPage(c, next) {
  const { app, redirect } = c.req.query()
  if ((app && !product(app)) || (redirect && !validateRedirectUrl(redirect))) {
    return c.json({ message: '应用或回调地址无效' }, 400)
  }
  return next()
}
app.get('/login', loginPage, serveStatic({ path: './dist/index.html' }))
app.get('/auth/login', loginPage, serveStatic({ path: './dist/index.html' }))
app.get('/auth/authorize', loginPage, (c, next) => {
  const redirect = c.req.query('redirect') || ''
  c.header('Cache-Control', 'no-store')
  if (c.req.query('direct') === '1' && redirect) {
    const token = extractToken(c)
    if (token) {
      const issued = createAuthCode(token, { appId: c.req.query('app') || 'hub-platform', redirect })
      if (issued.ok) return c.redirect(issued.redirectUrl, 302)
    }
  }
  return next()
}, serveStatic({ path: './dist/index.html' }))
export default app
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.PORT || 4180) }, (i) =>
    console.log('豚豚已启动', i.port),
  )
