// One identity per product, including products delivered by the same service.
const products = [
  ['hub-platform', '数命平台总台', 'sparkles', 'violet', 'ent-office-800', '/', 'hub'],
  ['11-tuntun-mutual', '豚豚校园互助', 'shopping-bag', 'coral', 'campus-walk-800', '', 'tuntun'],
  ['12-tuntun-privacy', '豚豚隐私护盾', 'circle-check', 'emerald', 'campus-walk-800'],
  ['13-tuntun-ledger', '豚豚担保账本', 'arrow-left-right', 'amber', 'tuntun-meal'],
  ['14-tuntun-trust', '豚豚校园信用', 'award', 'violet', 'tuntun-parcel'],
  ['15-tuntun-route', '豚豚顺路匹配', 'compass', 'sky', 'tuntun-book'],
  ['16-tuntun-memory', '豚豚记忆日记', 'sparkles', 'rose', 'campus-walk-800'],
  ['17-noodle-shop', '陶仙居面馆', 'flame', 'amber', 'txj-noodle-close', '/kitchen', 'taoxianju noodle 17-qr-ordering'],
  ['18-voice-ledger', '陶仙居语音记账', 'volume-1', 'emerald', 'txj-kitchen-cook'],
  ['19-review-reply', '外卖评价回复', 'message-circle-heart', 'coral', 'txj-street-dine', '', 'review 19-takeout-review'],
  ['20-noodle-poster', '鱼籽炸酱面海报', 'gift', 'rose', 'txj-noodle-top', '', 'poster'],
  ['21-member-repurchase', '老顾客复购助手', 'star', 'amber', 'txj-storefront'],
  ['22-culture-design', '墨以文创工坊', 'sparkles', 'sky', 'shop-craft-800', '/tool?id=design', 'pattern design 22-cultural-event'],
  ['23-heritage-guide', '江岸老街导览', 'map-pin', 'emerald', 'heritage/01-bagong', '', 'laojie heritage 23-heritage'],
  ['24-event-ops', '文化活动策划与报名', 'clock', 'amber', '/covers/event-effect.jpg', '/tool?id=plan', 'culture event'],
  ['25-aigc-audit', 'AI 图片标识检查', 'circle-check', 'emerald', 'shop-craft-800', '/tool?id=audit', 'audit'],
  ['26-event-space', '活动场地布置', 'grid', 'violet', '/covers/event-effect.jpg', '/tool?id=event', 'layout'],
  ['27-print-quote', '物料清单与报价', 'shopping-cart-plus', 'emerald', 'ent-office-800', '/tool?id=print', 'print'],
  ['28-site-checkin', '施工进度与验收打卡', 'circle-check', 'sky', '/covers/site.jpg', '/tool?id=site', 'checkin site 28-police-vision'],
  ['29-print-file', '设计稿印前输出', 'send', 'amber', 'ent-warehouse-800', '/tool?id=print&tab=prepress', 'prepress'],
  ['30-creative-studio', '一句话开店', 'store', 'coral', 'card-tanhualin-1400', '', 'shop 30-one-sentence-shop'],
  ['31-enterprise-diag', '企业 AI 转型诊断', 'award', 'violet', 'ent-office-800', '', 'diag 31-enterprise-ai-diag'],
  ['32-hotel', '巴公邸住客助手', 'home', 'amber', 'heritage/01-bagong', '/tool?id=house', 'hotel house'],
  ['33-mark-capsule', '马克时间胶囊', 'clock', 'violet', 'heritage/02-soong-ching-ling', '', 'mark 33-mark-time-capsule'],
  ['34-accessible-cafe', '同心无障碍咖啡馆', 'coffee', 'amber', 'cafe-warm-800', '', 'cafe'],
]

const byKey = new Map()
export const BINDABLE_APPS = products.map(([id, name, icon, tone, image, route, aliases]) => {
  const orderNo = id === 'hub-platform' ? '00' : id.slice(0, 2)
  const photo = image.startsWith('/') ? image : '/photos/' + image + '.webp'
  const app = { id, orderNo, name, icon, tone, photo, route: route || '/deliverable?agent=' + orderNo }
  for (const key of [id, orderNo, ...(aliases?.split(' ') || [])]) byKey.set(key, app)
  return app
})

export function product(key) {
  return byKey.get(String(key || '').trim().toLowerCase())
}

// Only gate management views. Guest Q&A, registration and table orders stay public.
export function adminProduct(url) {
  const p = url.searchParams
  if (url.pathname === '/kitchen') return '17'
  if (url.pathname === '/deliverable' || url.pathname === '/studio') {
    const id = product(p.get('agent'))?.orderNo
    if (['17', '18', '21'].includes(id) && !(id === '17' && p.has('table'))) return id
  }
  if (url.pathname !== '/tool') return null
  const id = p.get('id')
  if (id === 'store') return '17'
  if (id === 'plan' && p.get('view') === 'admin') return '24'
  if (['street', 'house'].includes(id) && ['tickets', 'admin'].includes(p.get('page') || p.get('view'))) return id === 'house' ? '32' : '23'
  if (['audit', 'design'].includes(id) && p.get('tab') === 'registry') return id === 'audit' ? '25' : '22'
  return null
}

export function loginFor(app, url) {
  return '/login?' + new URLSearchParams({ app, redirect: url.pathname + url.search + url.hash })
}
