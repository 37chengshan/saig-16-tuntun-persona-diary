import { z } from 'zod'
import { scrub } from '../src/privacy.mjs'
import { violations } from './guard.mjs'
import { predict } from './runtime.mjs'
import Papa from 'papaparse'
const issues = {
  异物: /异物|头发|塑料片|虫|玻璃|钢丝|吃完.{0,4}不舒服/,
  漏错餐: /少装|漏餐|少送|漏送|没给|没放|少了.*份|点的.*送了|送错/,
  洒漏: /洒|汤漏|一袋汤|汤全在/,
  超时: /分钟|小时|超时|延误|下午茶|等了|等待/,
  服务: /客服|挂断|没人|联系不上|服务/,
  温度: /凉|冷|温度/,
  备注: /备注|勾选|说了少/,
  包装: /袋|盒|包装|封口/,
  分量: /不够|分量|放大镜|加的|鱼籽.*少|薄薄|面量|拌不开/,
  价格: /块钱|不值|性价比|多花|价格/,
  口味: /咸|腥|坨|口味|辣|淡|软|粘|油/,
}
export const row = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  text: z.string().trim().min(1).max(4000).transform(scrub),
  stars: z.number().int().min(1).max(5).nullish(),
})
export const input = z.object({
  reviews: z
    .array(row)
    .min(1)
    .max(50)
    .refine((a) => new Set(a.map((r) => r.id)).size === a.length),
  local: z.boolean().optional(),
})
export function classifyReview({ text, stars }) {
  const s = text.replace(/没有腥味|没(?:有)?(?:洒|漏|坨)|不腥|不咸|不比.+差|不油/g, '')
  if (/现在满意|处理得很快|已经解决/.test(s)) return 'good'
  if (
    /异物|塑料片|玻璃|头发|有虫|没给|不值|没敢吃|很差|失望|不想再|放大镜|超时|不[会再]+点|打翻|漏餐|漏送|少装|少送|没放|没法吃|吃不下|挂断|没人搭理|不理人|凉透|凉了|凉透|冷了|根本|洒在|汤全在|拿错了|太少|咸得|太咸|不是一般的咸|非常咸|没封|没看|拌不开|看不到|吃不了|扔了|等成|差评|很糟|破了|漏得|有腥味|明显比.*少|等了.*小时|备注.*(反|还是|没有|全是|却)|点的.*送了|少了.*份/.test(
      s,
    )
  )
    return 'bad'
  if (
    /中规中矩|一般[般，,。]|还行|还可以|勉强|正常|不过等待|一点软|口味偏淡|没什么|没有惊喜|会更好。$/.test(s)
  )
    return 'neutral'
  if (
    /很香|好吃|满意|好评|很喜欢|很快|下次还|很开心|谢谢|脆脆|很足|放心点|完好|分装也仔细|刚好吃完|不是一般的香|老顾客|还烫|钱花得值|推荐|回购/.test(
      s,
    )
  )
    return 'good'
  return stars >= 4 ? 'good' : stars && stars < 3 ? 'bad' : 'neutral'
}
export function localRow(r) {
  const category = classifyReview(r),
    tags =
      category === 'good'
        ? []
        : Object.entries(issues)
            .filter(([, re]) => re.test(r.text))
            .map(([k]) => k)
  return { category, issues: tags, summary6Chars: r.text.slice(0, 6) }
}
export async function classify({ reviews, local }, predictor = predict) {
  const chunks = []
  for (let i = 0; i < reviews.length; i += 10) chunks.push(reviews.slice(i, i + 10))
  return (
    await Promise.all(
      chunks.map(async (batch) => {
        let result,
          source = '自动初分'
        if (!local) {
          try {
            result = await predictor(batch, AbortSignal.timeout(15000))
            source = '智能分类'
          } catch {}
        }
        return batch.map((r, i) => ({ ...r, ...(result?.[i] || localRow(r)), id: r.id, source }))
      }),
    )
  ).flat()
}
export const session = z.string().regex(/^[\w-]{6,64}$/)
export const confirm = z
  .object({
    sessionKey: session,
    review: row.extend({ category: z.enum(['bad', 'neutral', 'good']) }),
    reply: z.string().trim().min(1).max(1200),
    confirmed: z.literal(true),
    second: z.boolean().optional(),
  })
  .superRefine((v, c) => {
    if ((v.review.category === 'bad' || classifyReview(v.review) === 'bad') && !v.second)
      c.addIssue({ code: 'custom', message: '差评须再次确认' })
    if (violations(v.reply).length) c.addIssue({ code: 'custom', message: '请调整回复内容' })
  })
export function csv(rows) {
  return (
    '\ufeff' +
    Papa.unparse(
      [
        ['编号', '原评', '分类', '店主定稿', '保存时间'],
        ...rows.map((x) => [
          x.review.id,
          x.review.text,
          { good: '好评', bad: '差评', neutral: '中评' }[x.review.category],
          x.reply,
          x.at,
        ]),
      ],
      { escapeFormulae: true },
    )
  )
}
