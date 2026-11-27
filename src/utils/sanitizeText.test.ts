import { describe, expect, it } from 'vitest'
import { sanitizeText } from './sanitizeText'

describe('sanitizeText', () => {
  it('去首尾空白并合并连续空白', () => {
    expect(sanitizeText('  示例   科技  ')).toBe('示例 科技')
  })

  it('合并全角空格与换行', () => {
    expect(sanitizeText('示例\u3000\u3000科技\n\n公司')).toBe('示例 科技 公司')
  })

  it('清除零宽字符', () => {
    expect(sanitizeText('示\u200B例\u200C科\u200D技')).toBe('示例科技')
  })

  it('空串保持空串', () => {
    expect(sanitizeText('   ')).toBe('')
  })
})