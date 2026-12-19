import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { signedInFor } from './auth.mjs'
import { getLiveState, performLiveAction } from './tuntun-live.mjs'

const root = () => process.env.HUB_EVIDENCE_DIR || '.local/tuntun-evidence'
function context(c) {
  const user = signedInFor(c, '11')
  const demo = c.req.query('demo') === '1'
  const id = c.req.param('id')
  const order = demo ? null : getLiveState().sim.orders.find((o) => o.id === id)
  const allowed =
    demo ||
    (user &&
      order &&
      (user.id === order.requester?.id ||
        user.id === order.helperAccount?.id ||
        user.role === '复核员'))
  return { user, demo, id, order, allowed }
}
function imageType(data) {
  if (data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
    return 'image/png'
  if (data.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg'
  if (
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp'
}
export function mountEvidence(app) {
  app.post('/api/tuntun/orders/:id/evidence', async (c) => {
    const { user, demo, id, order, allowed } = context(c)
    if (
      !allowed ||
      !/^T[0-9]+$/.test(id) ||
      (demo &&
        !user &&
        !['localhost', '127.0.0.1'].includes(new URL(c.req.url).hostname))
    )
      return c.json({ message: '请先登录' }, 403)
    if (!demo && (order.state !== '人工复核' || user.role === '复核员'))
      return c.json({ message: '当前不可上传' }, 409)
    const data = Buffer.from(await c.req.arrayBuffer())
    if (data.length > 2 * 1024 * 1024 || data.length < 64 || !imageType(data))
      return c.json({ message: '请上传 2 MB 以内的图片' }, 400)
    const key = randomBytes(16).toString('hex')
    mkdirSync(root(), { recursive: true, mode: 0o700 })
    const target = join(root(), (demo ? 'demo-' : 'live-') + key)
    writeFileSync(target, data, { mode: 0o600, flag: 'wx' })
    if (!demo) {
      const result = performLiveAction(
        id,
        { action: 'evidence', value: key },
        user,
      )
      if (!result.ok) {
        unlinkSync(target)
        return c.json({ message: result.message }, result.status)
      }
    }
    return c.json({ ok: true, id: key }, 201)
  })
  app.get('/api/tuntun/orders/:id/evidence/:key', (c) => {
    const { allowed, demo, order } = context(c),
      key = c.req.param('key')
    if (
      !allowed ||
      !/^[a-f0-9]{32}$/.test(key) ||
      (!demo && order.evidenceId !== key)
    )
      return c.notFound()
    try {
      const data = readFileSync(join(root(), (demo ? 'demo-' : 'live-') + key))
      return c.body(data, 200, {
        'Content-Type': imageType(data),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      })
    } catch {
      return c.notFound()
    }
  })
}
