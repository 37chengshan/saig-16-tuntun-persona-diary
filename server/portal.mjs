import tools from '../hub/portal.manifest.json' with { type: 'json' }
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
const hostname = '127.0.0.1'
const HEALTH_TIMEOUT_MS = 1_800

/** A failed local health check leaves the tool listed but unavailable. */
export async function probe({ port, key, expected, path }) {
  const url = new URL(path, 'http://' + hostname + ':' + port)
  url.searchParams.set('from', 'hub')
  let available = false
  try {
    const r = await fetch(url.origin + (key === 'title' ? '/' : '/api/health'), {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      redirect: 'error',
    })
    if (r.ok && key === 'title')
      available = (await r.text()).match(/<title>([^<]*)<\/title>/i)?.[1]?.includes(expected) ?? false
    else if (r.ok && r.headers.get('content-type')?.includes('application/json')) {
      const json = await r.json()
      available =
        (json.ok === true || json.status === 'ok') &&
        (expected === true ? !!json[key] : json[key] === expected)
    }
  } catch {
    return { available: false, url: url.href }
  }
  return { available, url: url.href }
}
export async function status() {
  return Promise.all(tools.map(async (t) => ({ ...t, ...(await probe(t)) })))
}
export function startServices() {
  const children = []
  const minimal = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    LANG: 'en_US.UTF-8',
    PYTHONDONTWRITEBYTECODE: '1',
    ...(process.env.OPENDESIGN_API_KEY ? { OPENDESIGN_API_KEY: process.env.OPENDESIGN_API_KEY } : {}),
    ...(process.env.OPENDESIGN_BASE_URL ? { OPENDESIGN_BASE_URL: process.env.OPENDESIGN_BASE_URL } : {}),
  }
  const py = existsSync('/opt/homebrew/bin/python3.12') ? '/opt/homebrew/bin/python3.12' : 'python3'
  const event26Dir = process.env.EVENT_26_DIR || '.local/event-26'
  const site28Dir = process.env.SITE_28_DIR || '.local/site-28'
  for (const [port, cwd, cmd, args] of [
    [4191, '.local/restaurant', py, ['-m', 'uvicorn', 'server.app:app', '--host', hostname, '--port', '4191', '--no-access-log']],
    [4194, '.local/print', py, ['-m', 'uvicorn', 'server.app:app', '--host', hostname, '--port', '4194', '--no-access-log']],
    [4193, event26Dir, process.execPath, ['service/index.mjs']],
    [4195, site28Dir, process.execPath, ['service/server.mjs']],
  ]) {
    if (!existsSync(cwd)) continue
    const p = spawn(cmd, args, {
      cwd,
      env: { ...minimal, HOST: hostname, PORT: String(port) },
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    p.on('error', () => console.warn('启动失败', port))
    children.push(p)
  }
  for (const [port, root] of [
    [4192, '../../workspaces/saig-orders/saig-kimi-2/orders/item60-accessible-cafe/dist'],
  ]) {
    if (!existsSync(root)) continue
    const a = new Hono()
    a.use('*', serveStatic({ root }))
    const s = serve({ port, hostname, fetch: a.fetch })
    s.on('error', () => console.warn('未能监听', port))
  }
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.on(sig, () => {
      for (const p of children) p.kill()
      process.exit()
    })
  process.on('exit', () => {
    for (const p of children) p.kill()
  })
}
