import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { streamSSE } from 'hono/streaming'
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { registry, resolve, request, model, modelId, runChat } from './runtime.mjs'
import { input, classify, confirm, csv, session } from './review.mjs'
import { violations } from './guard.mjs'
import { scrub } from '../src/privacy.mjs'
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
app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin'),
    host = c.req.header('Host')
  if ((host && !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) || (origin && origin !== 'http://' + host))
    return c.json({ message: '只允许本机访问' }, 403)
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
if (!only) {
  const portal = await import('./portal.mjs')
  app.get('/api/hub/tools', async (c) => c.json(await portal.status()))
  if (
    process.env.HUB_TOOLS !== '0' &&
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
  )
    portal.startServices()
}
async function chat(c) {
  const a = resolve(c.req.param('id') || '19')
  if (!a || !allowed(a.m.orderNo)) return c.json({ message: '未开放此应用' }, 404)
  const parsed = request.safeParse(await c.req.json())
  if (!parsed.success) return c.json({ message: '请检查消息长度和附件内容。' }, 400)
  let llm
  try {
    llm = model()
  } catch (e) {
    return c.json({ code: e.code, message: e.message }, e.status)
  }
  return streamSSE(c, async (s) => {
    const ctrl = new AbortController(),
      deadline = AbortSignal.timeout(45000)
    s.onAbort(() => ctrl.abort())
    const send = (event, data) => s.writeSSE({ event, data: JSON.stringify(data) })
    try {
      await runChat(a, parsed.data, send, llm, AbortSignal.any([ctrl.signal, deadline]))
    } catch (e) {
      if (ctrl.signal.aborted) return
      const code = deadline.aborted
        ? 'upstream_timeout'
        : e.code === 'compliance_blocked'
          ? e.code
          : 'upstream_http_error'
      await send('orb_state', { phase: 'error', look: 'working', label: '未完成' })
      await send('error', {
        code,
        message:
          code === 'compliance_blocked'
            ? '内容未通过检查，请手动调整。'
            : deadline.aborted
              ? '等待超过 45 秒，请重试。'
              : '模型暂时无法生成，请重试。',
        retryable: true,
      })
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
app.post('/api/hub/check', async (c) => c.json({ hits: violations((await c.req.json()).text) }))
if (allowed('31'))
  app.post('/api/hub/diagnosis', async (c) =>
    c.json(
      JSON.parse(
        await worker(
          existsSync('/opt/homebrew/bin/python3.12') ? '/opt/homebrew/bin/python3.12' : 'python3',
          ['-B', 'agents/31-enterprise-ai-diag/run.py'],
          JSON.stringify(await c.req.json()),
        ),
      ),
    ),
  )
if (allowed('19')) {
  app.post('/api/reviews/analyze', chat)
  app.post('/api/reviews/batch-classify', async (c) => {
    const data = input.parse(await c.req.json())
    return c.json({ reviews: await classify(data) })
  })
  function ledger(k) {
    const path = '.local/ledger/' + session.parse(k) + '.json'
    return { path, rows: existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [] }
  }
  app.post('/api/reviews/confirm', async (c) => {
    const d = confirm.safeParse(await c.req.json())
    if (!d.success) return c.json({ message: '请核对回复、隐私或差评二次确认。' }, 422)
    const { path, rows } = ledger(d.data.sessionKey)
    const entry = { review: d.data.review, reply: d.data.reply, at: new Date().toISOString() }
    const old = rows.find((r) => r.review.id === entry.review.id)
    if (old)
      return old.reply === entry.reply && old.review.text === entry.review.text
        ? c.json(old)
        : c.json({ message: '已定稿，不能覆盖。' }, 409)
    mkdirSync('.local/ledger', { recursive: true, mode: 0o700 })
    writeFileSync(path + '.tmp', JSON.stringify([...rows, entry]), { mode: 0o600 })
    renameSync(path + '.tmp', path)
    return c.json(entry)
  })
  app.get('/api/reviews/export.csv', (c) => {
    const { rows } = ledger(c.req.header('X-Session-Key'))
    return c.body(csv(rows), 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="reviews.csv"',
    })
  })
}
app.all('/api/taoxianju/*', async (c) => {
  const rest = c.req.path.replace(/^\/api\/taoxianju/, '') || '/'
  const upstreamPath = rest === '/health' ? '/api/health' : rest.startsWith('/api/') ? rest : '/api' + (rest.startsWith('/') ? rest : '/' + rest)
  const qs = new URL(c.req.url).search
  const target = 'http://127.0.0.1:' + (process.env.TAOXIANJU_PORT || '4191') + upstreamPath + qs
  const isSse =
    upstreamPath === '/api/kitchen/stream' ||
    rest.endsWith('/kitchen/stream') ||
    (c.req.header('accept') || '').includes('text/event-stream')
  try {
    const headers = {}
    for (const h of ['content-type', 'x-owner-token', 'authorization', 'accept', 'last-event-id']) {
      const v = c.req.header(h)
      if (v) headers[h] = v
    }
    const method = c.req.method
    const body = method === 'GET' || method === 'HEAD' ? undefined : await c.req.arrayBuffer()
    const r = await fetch(target, {
      method,
      headers,
      body,
      signal: isSse ? c.req.raw.signal : AbortSignal.timeout(15000),
    })
    const ct = r.headers.get('content-type') || (isSse ? 'text/event-stream; charset=utf-8' : 'application/json')
    const outHeaders = isSse
      ? {
          'content-type': ct,
          'cache-control': 'no-cache, no-store',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        }
      : { 'content-type': ct, 'cache-control': 'no-store' }
    return new Response(r.body, { status: r.status, headers: outHeaders })
  } catch {
    if (isSse && c.req.raw.signal?.aborted) return new Response(null, { status: 499 })
    return c.json({ ok: false, offline: true, message: '陶仙居本机门店服务(4191)未启动，已切换离线模式' }, 503)
  }
})
app.all('/api/*', (c) => c.json({ message: '没有此接口' }, 404))
app.get('/', serveStatic({ path: './dist/welcome.html' }))
app.use('*', serveStatic({ root: './dist' }))
app.get('/studio', serveStatic({ path: './dist/index.html' }))
app.get('/tool', serveStatic({ path: './dist/index.html' }))
export default app
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.PORT || 4180) }, (i) =>
    console.log('总站已启动', i.port),
  )
