import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { product } from '../src/products.mjs'

const DEFAULT_AUTH_FILE = '.local/hub-auth.json'

function authFilePath() {
  return process.env.HUB_AUTH_FILE || DEFAULT_AUTH_FILE
}

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(String(password), salt, 32).toString('hex')
  return `${salt}:${hash}`
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false
  const [salt, expectedHex] = stored.split(':')
  const actual = scryptSync(String(password), salt, 32)
  const expected = Buffer.from(expectedHex, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function seedStore() {
  const now = new Date().toISOString()
  return {
    users: [
      {
        id: 'u-xiaoman',
        username: 'xiaoman',
        phone: '13800000001',
        displayName: '小满',
        role: '求助主人',
        campus: '江城大学 · 二号楼',
        rosterId: 0,
        passwordHash: hashPassword('123456'),
        boundApps: ['hub-platform', '11-tuntun-mutual'],
        createdAt: now,
      },
      {
        id: 'u-xinghe',
        username: 'xinghe',
        phone: '13800000002',
        displayName: '星河',
        role: '顺路同学',
        campus: '江城大学 · 图书馆',
        rosterId: 17,
        passwordHash: hashPassword('123456'),
        boundApps: ['hub-platform', '11-tuntun-mutual'],
        createdAt: now,
      },
      {
        id: 'u-qingyou',
        username: 'qingyou',
        phone: '13800000003',
        displayName: '青柚',
        role: '顺路同学',
        campus: '江城大学 · 东门',
        rosterId: 9,
        passwordHash: hashPassword('123456'),
        boundApps: ['hub-platform', '11-tuntun-mutual'],
        createdAt: now,
      },
    ],
    sessions: {},
  }
}

export function signedInFor(c, app) {
  const user = getSessionUser(extractToken(c))
  return user && (!user.localApp || user.localApp === product(app)?.id) ? user : null
}

function loadStore() {
  const file = authFilePath()
  if (!existsSync(file)) {
    const initial = seedStore()
    saveStore(initial)
    return initial
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(parsed.users) || typeof parsed.sessions !== 'object' || !parsed.sessions) {
      const reset = seedStore()
      saveStore(reset)
      return reset
    }
    return parsed
  } catch {
    const reset = seedStore()
    saveStore(reset)
    return reset
  }
}

function saveStore(store) {
  const file = authFilePath()
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeFileSync(file + '.tmp', JSON.stringify(store, null, 2), { mode: 0o600 })
  renameSync(file + '.tmp', file)
}

export function publicUser(u) {
  if (!u) return null
  const boundApps = [...new Set((u.boundApps || []).map((id) => product(id)?.id).filter(Boolean))]
  return {
    id: u.id,
    username: u.username,
    localApp: u.localApp || null,
    displayName: u.displayName,
    role: u.role || '校园成员',
    campus: u.campus || '江城校园圈',
    rosterId: typeof u.rosterId === 'number' ? u.rosterId : null,
    boundApps,
    platformBound: boundApps.includes('hub-platform'),
    createdAt: u.createdAt,
  }
}

export function extractToken(c) {
  const auth = c.req.header('Authorization') || ''
  if (auth.startsWith('Bearer ')) {
    const tok = auth.slice(7).trim()
    if (tok) return tok
  }
  const cookie = c.req.header('Cookie') || ''
  const match = cookie.match(/(?:^|;\s*)hub_sid=([a-f0-9]{16,128})/i)
  return match ? match[1] : ''
}

function createSession(store, userId) {
  const token = randomBytes(24).toString('hex')
  store.sessions[token] = { userId, createdAt: new Date().toISOString() }
  // 限制最多保留 80 条活跃会话，防止文件无限增长
  const keys = Object.keys(store.sessions)
  if (keys.length > 80) {
    for (const k of keys.slice(0, keys.length - 80)) delete store.sessions[k]
  }
  return token
}

export function loginUser({ username, password, bindApps = [], localApp }) {
  const scope = localApp ? product(localApp)?.id : null
  if (localApp && !scope) return { ok: false, status: 400, message: '应用不存在。' }
  const account = String(username || '').trim().toLowerCase()
  const pwd = String(password || '')
  if (!account || !pwd) {
    return { ok: false, status: 400, message: '请输入账号和密码。' }
  }
  const store = loadStore()
  const user = store.users.find(
    (u) => (u.localApp || null) === scope && (u.username.toLowerCase() === account || u.phone === account),
  )
  if (!user || !verifyPassword(pwd, user.passwordHash)) {
    return { ok: false, status: 401, message: '账号或密码不正确。' }
  }
  if (!scope && Array.isArray(bindApps) && bindApps.length) {
    user.boundApps = [...new Set([...publicUser(user).boundApps, ...bindApps.map((id) => product(id)?.id).filter(Boolean)])]
  }
  const token = createSession(store, user.id)
  saveStore(store)
  return { ok: true, status: 200, user: publicUser(user), token }
}

export function registerUser({ username, password, displayName, campus, bindApps = ['hub-platform'], localApp }) {
  const scope = localApp ? product(localApp)?.id : null
  if (localApp && !scope) return { ok: false, status: 400, message: '应用不存在。' }
  const cleanUser = String(username || '')
    .trim()
    .toLowerCase()
  const pwd = String(password || '')
  const nick = String(displayName || '').trim() || cleanUser
  if (!/^[a-z0-9_.-]{2,24}$/.test(cleanUser)) {
    return { ok: false, status: 400, message: '账号需为 2–24 位字母、数字或下划线。' }
  }
  if (pwd.length < 6 || pwd.length > 64) {
    return { ok: false, status: 400, message: '密码长度需为 6–64 位。' }
  }
  if (nick.length > 20) {
    return { ok: false, status: 400, message: '昵称不超过 20 字。' }
  }
  const store = loadStore()
  if (store.users.some((u) => (u.localApp || null) === scope && (u.username === cleanUser || u.phone === cleanUser))) {
    return { ok: false, status: 409, message: '该账号已存在，请直接登录或更换账号名。' }
  }
  const newUser = {
    id: 'u-' + randomBytes(6).toString('hex'),
    username: cleanUser,
    displayName: nick,
    role: '新注册成员',
    campus: String(campus || '江城校园圈').trim().slice(0, 32) || '江城校园圈',
    rosterId: null,
    passwordHash: hashPassword(pwd),
    localApp: scope,
    boundApps: scope ? [scope] : [...new Set(['hub-platform', ...(Array.isArray(bindApps) ? bindApps : []).map((id) => product(id)?.id).filter(Boolean)])],
    createdAt: new Date().toISOString(),
  }
  store.users.push(newUser)
  const token = createSession(store, newUser.id)
  saveStore(store)
  return { ok: true, status: 201, user: publicUser(newUser), token }
}

export function getSessionUser(token) {
  if (!token) return null
  const store = loadStore()
  const sess = store.sessions[token]
  if (!sess) return null
  const user = store.users.find((u) => u.id === sess.userId)
  return user ? publicUser(user) : null
}

export function bindUserApp(token, { appId, bind = true }) {
  if (!token) return { ok: false, status: 401, message: '请先登录账号。' }
  const cleanApp = product(appId)?.id
  if (!cleanApp) {
    return { ok: false, status: 400, message: '无效的应用标识。' }
  }
  const store = loadStore()
  const sess = store.sessions[token]
  if (!sess) return { ok: false, status: 401, message: '登录状态已失效，请重新登录。' }
  const user = store.users.find((u) => u.id === sess.userId)
  if (!user) return { ok: false, status: 401, message: '账号不存在。' }
  if (user.localApp) return { ok: false, status: 403, message: '请使用数命账号绑定应用。' }
  const next = new Set(publicUser(user).boundApps)
  if (bind) next.add(cleanApp)
  else next.delete(cleanApp)
  user.boundApps = [...next]
  saveStore(store)
  return { ok: true, status: 200, user: publicUser(user) }
}

export function logoutSession(token) {
  if (!token) return { ok: true }
  const store = loadStore()
  if (store.sessions[token]) {
    delete store.sessions[token]
    saveStore(store)
  }
  return { ok: true }
}

const AUTH_CODES = new Map()
const AUTH_CODE_TTL_MS = 120_000

function pruneAuthCodes(now = Date.now()) {
  for (const [code, rec] of AUTH_CODES.entries()) {
    if (!rec || rec.expiresAt <= now) AUTH_CODES.delete(code)
  }
}

export function validateRedirectUrl(rawRedirect) {
  const value = String(rawRedirect || '').trim()
  if (!value || /[\\\u0000-\u001f]/.test(value)) return null
  if (value.startsWith('/') && !value.startsWith('//')) {
    const u = new URL(value, 'https://localhost')
    if (u.pathname.startsWith('//')) return null
    return u.pathname + u.search + u.hash
  }
  try {
    const u = new URL(value)
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null
    const host = u.hostname.toLowerCase()
    const allowedSuffix = String(process.env.SAIG_PUBLIC_DOMAIN || 'citygenius.top').trim().toLowerCase()
    const isLocal = host === '127.0.0.1' || host === 'localhost'
    const isPublic = Boolean(allowedSuffix && (host === allowedSuffix || host.endsWith('.' + allowedSuffix)))
    if (!isLocal && (!isPublic || u.protocol !== 'https:')) return null
    return u.toString()
  } catch {
    return null
  }
}

export function appendCodeToRedirect(validRedirect, code) {
  const u = new URL(validRedirect, 'https://localhost')
  u.searchParams.set('code', code)
  return validRedirect.startsWith('/') ? u.pathname + u.search + u.hash : u.href
}

export function createAuthCode(token, { appId = 'hub-platform', redirect = '' } = {}) {
  if (!token) return { ok: false, status: 401, message: '请先登录数命账号。' }
  const validRedirect = validateRedirectUrl(redirect)
  if (!validRedirect) return { ok: false, status: 400, message: '不允许的回调地址。' }
  const cleanApp = product(appId)?.id
  if (!cleanApp) {
    return { ok: false, status: 400, message: '无效的应用标识。' }
  }
  const store = loadStore()
  const sess = store.sessions[token]
  if (!sess) return { ok: false, status: 401, message: '登录状态已失效，请重新登录。' }
  const user = store.users.find((u) => u.id === sess.userId)
  if (!user) return { ok: false, status: 401, message: '账号不存在。' }

  if (user.localApp && user.localApp !== cleanApp) {
    return { ok: false, status: 403, message: '请改用数命账号登录此产品。' }
  }
  if (!user.localApp && !user.boundApps.includes(cleanApp)) {
    user.boundApps = [...new Set([...publicUser(user).boundApps, 'hub-platform', cleanApp])]
    saveStore(store)
  }

  pruneAuthCodes()
  const code = 'sc_' + randomBytes(20).toString('hex')
  AUTH_CODES.set(code, {
    userId: user.id,
    appId: cleanApp,
    redirect: validRedirect,
    expiresAt: Date.now() + AUTH_CODE_TTL_MS,
  })
  return {
    ok: true,
    status: 200,
    code,
    redirectUrl: appendCodeToRedirect(validRedirect, code),
    user: publicUser(user),
  }
}

export function exchangeAuthCode(code, expectedAppId = '') {
  pruneAuthCodes()
  const cleanCode = String(code || '').trim()
  if (!cleanCode) return { ok: false, status: 400, message: '缺少授权码。' }
  const rec = AUTH_CODES.get(cleanCode)
  if (!rec) return { ok: false, status: 400, message: '授权码无效或已被使用。' }
  AUTH_CODES.delete(cleanCode)
  if (rec.expiresAt <= Date.now()) {
    return { ok: false, status: 400, message: '授权码已过期，请重新登录。' }
  }
  if (expectedAppId && product(expectedAppId)?.id !== rec.appId) {
    return { ok: false, status: 400, message: '应用标识与授权码不匹配。' }
  }
  const store = loadStore()
  const user = store.users.find((u) => u.id === rec.userId)
  if (!user) return { ok: false, status: 404, message: '授权对应的账号不存在。' }
  const token = createSession(store, user.id)
  saveStore(store)
  return {
    ok: true,
    status: 200,
    token,
    user: publicUser(user),
    app: rec.appId,
  }
}
