import { hasPrivate } from '../src/privacy.mjs'

const ROI_PROMISE_RE =
  /(?:增收|降本|提效|节省成本|节约成本|节省人工|节约人工|月净节省|估算节省|省下|提升效率|提高效率|转化率提升|业绩增长|利润增长|ROI|投入产出比|回本)(?:周期|月份|时间)?.{0,12}(?:\d+(?:\.\d+)?%|\d+(?:\.\d+)?(?:万|千元|元|倍|个月|月|周|天))|(?:保证|承诺|必定|稳赚|保底).{0,12}(?:增收|盈利|降本|回本|翻倍|效果|不赔|(?:净|多)?赚\s*\d+|\d+(?:\.\d+)?\s*(?:万|千元|元|倍))|稳赚不赔|包赚不赔|100%准确|零失误|包过|包赚/giu

const AD_AND_EFFICACY_RE =
  /最正宗|全网最|全网最低|国家级唯一|国家级(?!旅游休闲街区|历史文化街区|文物保护|重点文物|工业遗产|非物质文化遗产|非遗)|最高级|最佳|纯天然零添加|第一(?!步|次|天|页|条|项|批|版|章|节|部分|时间|视觉|个|层|阶段|轮|行|列|张|份|年|月|周|届|号|种|类|碗|口|单|位|眼|问|句|封|回|期|档|座|栋|幢|所|处|站|代|任|手|线|现场|责任|要务|梯队|锅)|顶级|保健|养胃|暖胃|根治|包治|治愈|药到病除|绝对有效|绝对管用|绝对安全|百分百有效|100%有效|五星.{0,5}(?:返|送|奖励)|好评.{0,4}(?:返|赠|送|换)|改.{0,2}好评|删.{0,2}差评|刷好评|返现|百分百保证/g

export function violations(text, orderNo = '') {
  const normalized = String(text ?? '')
    .normalize('NFKC')
    .replace(/[\s\u200b-\u200f\ufeff]/gu, '')
  const hits = normalized.match(AD_AND_EFFICACY_RE) || []
  const roiHits = normalized.match(ROI_PROMISE_RE) || []
  if (roiHits.length) hits.push(...(orderNo === '31' ? ['收益承诺红线'] : roiHits))
  if (orderNo === '31' && /(?:\d+(?:\.\d+)?\s*(?:个月|月|周|年)内?回本|回本周期\s*\d+|净收益)/.test(normalized)) {
    hits.push('收益承诺红线')
  }
  if (hasPrivate(text)) hits.push('个人信息')
  return [...new Set(hits)]
}
