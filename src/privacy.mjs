function norm(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
}

/** @param {unknown} s @returns {string} */
export function scrub(s) {
  return redact(norm(s))
}

function redact(normalized) {
  return normalized
    .replace(
      /(?:订单(?:编?号|(?=\s*[:：\dA-Z]))|单号|取件码|验证码|微信号|手机号|电话(?:号码)?|银行卡(?:号)?|卡号|联系人|姓名|收件人|收货人|收货地址|配送地址|详细地址|住址|身份证(?:号码|号)?|护照(?:号码|号)?|港澳台?通行证|台胞证|通行证(?:号码|号)?|证件(?:号码|号)?)\s*[:：=]?\s*[^，,。；;！!\n]{1,65}/gu,
      '[信息已隐藏]',
    )
    .replace(
      /\b(?:my\s+)?(?:passport|id\s*card|identity\s*card|travel\s*document|bank\s*card)(?:\s*(?:no\.?|number|id|#))?\s*(?:is|:|=|#)\s*[A-Za-z0-9 -]{6,24}/gi,
      '[证件已隐藏]',
    )
    .replace(
      /(?:我的|本人|住客|客人)?(?:护照|身份证|港澳台?通行证|台胞证|通行证|证件|银行卡)(?:号码|号)?\s*(?:是|为|[:：=#])?\s*[A-Za-z]{0,2}\d[\dA-Za-z -]{5,22}/gu,
      '[证件已隐藏]',
    )
    .replace(/(?<![A-Za-z0-9_./-])[A-Za-z]{1,2}\d{7,8}(?![A-Za-z0-9_./-])/g, '[证件已隐藏]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]+/gi, '[邮箱已隐藏]')
    .replace(/(?:\+?86[\s-]?)?1[3-9]\d(?:[\s-]*[\d*×xX]){8}/g, '[电话已隐藏]')
    .replace(
      /(?<![A-Za-z0-9_-])(?:0\d{2,3}-\d{7,8}|\d{15}|\d{17}[\dXx]|\d{9,19}|\d{4,6}(?:[\s-]\d{3,8}){2,4}[Xx]?)(?![A-Za-z0-9_-])/g,
      '[号码已隐藏]',
    )
    .replace(/[\p{Script=Han}]{1,3}(?:先生|女士|小姐|师傅)/gu, '[姓名已隐藏]')
    .replace(
      /[\p{Script=Han}\d]{1,20}(?:小区|花园|公寓|苑|家园|新村)[\p{Script=Han}\dA-Za-z-]{0,20}\d+(?:栋|幢|单元|楼|号|室|层)[\d栋幢号楼室单元层-]*/gu,
      '[地址已隐藏]',
    )
    .replace(
      /[\p{Script=Han}\d]{1,20}(?:街道|街|路|巷|大道)[\p{Script=Han}\dA-Za-z-]{0,20}\d+(?:栋|幢|单元|室)[\d栋幢号楼室单元层-]*/gu,
      '[地址已隐藏]',
    )
}

/** Return a redacted copy of a JSON value, including its object keys. */
export function clean(x) {
  return typeof x === 'string'
    ? scrub(x)
    : Array.isArray(x)
      ? x.map(clean)
      : x && typeof x === 'object'
        ? Object.fromEntries(Object.entries(x).map(([k, v]) => [scrub(k), clean(v)]))
        : x
}

export function hasPrivate(s) {
  const raw = norm(s)
  return redact(raw) !== raw
}

export function detectPrivate(s) {
  const raw = norm(s)
  const scrubbed = scrub(raw)
  return { detected: scrubbed !== raw, scrubbed }
}
