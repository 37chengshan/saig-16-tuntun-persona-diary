import { z } from 'zod'

export const CATEGORIES = [
  '带饭',
  '取件',
  '借书',
  '打印',
  '买水',
  '搬运',
  '带咖啡',
  '送伞',
  '其他互助',
] as const

export const PLACES = [
  '一号楼门口',
  '二号楼门口',
  '三号楼门口',
  '四号楼门口',
  '五号楼门口',
  '六号楼门口',
  '七号楼门口',
  '八号楼门口',
  '图书馆',
  '东门',
  '操场',
  '食堂',
  '西门',
  '教学楼',
] as const

export const label = '互助任务卡'

export const schema = z.object({
  kind: z.enum(CATEGORIES).default('带饭'),
  place: z.enum([...PLACES, ''] as [string, ...string[]]).default(''),
  due: z
    .string()
    .regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/)
    .default(''),
  fee: z.number().int().min(0).max(50).default(0),
})

export const instruction =
  '从用户求助中提取互助任务四项信息 { kind, place, due, fee } 写入当前画布草稿（place 仅限 14 个校内公共交接点，due 为 HH:mm，fee 为 0-50 整数，0 代表未提及待主人补填）；只写草稿不代主人确认，回复同学时禁用“四元组”等计算机术语，绝不写入任何个人敏感信息。'
