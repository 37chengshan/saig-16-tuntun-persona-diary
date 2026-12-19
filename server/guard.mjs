import { hasPrivate } from '../src/privacy.mjs'

const ROI_PROMISE_RE =
  /(?:增收|降本|提效|节省成本|节约成本|节省人工|节约人工|月净节省|估算节省|省下|提升效率|提高效率|转化率提升|业绩增长|利润增长|ROI|投入产出比|回本)(?:周期|月份|时间)?.{0,12}(?:\d+(?:\.\d+)?%|\d+(?:\.\d+)?(?:万|千元|元|倍|个月|月|周|天))|(?:保证|承诺|必定|稳赚|保底).{0,8}(?:增收|盈利|降本|回本|翻倍|效果)|100%准确|零失误|包过|包赚/giu

export function violations(text, orderNo = '') {
  const normalized = String(text ?? '')
    .normalize('NFKC')
    .replace(/[\s\u200b-\u200f\ufeff]/gu, '')
  const hits =
    normalized.match(
      /最正宗|全网最|全网最低|国家级唯一|纯天然零添加|第一(?!步|次|天|页|条|项|批|版|章|节|部分|时间|视觉|个|层|阶段|轮|行|列|张|份|年|月|周|届|号|种|类|碗|口|单|位|眼|问|句|封|回|期|档)|顶级|保健|养胃|暖胃|包治|治愈|五星.{0,5}(?:返|送|奖励)|好评.{0,4}(?:返|赠|送|换)|改.{0,2}好评|删.{0,2}差评|刷好评|返现|百分百保证/g,
    ) || []
  const roiHits = normalized.match(ROI_PROMISE_RE) || []
  if (roiHits.length) hits.push(...(orderNo === '31' ? ['收益承诺用语'] : roiHits))
  if (orderNo === '31' && /(?:\d+(?:\.\d+)?\s*(?:个月|月|周|年)内?回本|回本周期\s*\d+|净收益)/.test(normalized)) {
    hits.push('收益承诺用语')
  }
  if (hasPrivate(text)) hits.push('个人信息')
  return [...new Set(hits)]
}
