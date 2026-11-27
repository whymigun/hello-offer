import { describe, expect, it } from 'vitest'
import {
  clampMaxChars,
  countChars,
  DEFAULT_MAX_GREETING_CHARS,
  HARD_MAX_GREETING_CHARS,
  MIN_MAX_GREETING_CHARS,
} from './countChars'

describe('countChars', () => {
  it('空文本和纯空白为 0', () => {
    expect(countChars('')).toBe(0)
    expect(countChars('   ')).toBe(0)
  })

  it('汉字、标点各计 1', () => {
    expect(countChars('你好，世界。')).toBe(6)
  })

  it('字母与内部空格各计 1', () => {
    expect(countChars('Hi there')).toBe(8)
  })

  it('emoji 按 1 个字符计', () => {
    expect(countChars('👋好')).toBe(2)
  })

  it('去除首尾空白后计数', () => {
    expect(countChars(' 你好 ')).toBe(2)
  })

  it('默认上限 50、硬顶 200、下限 1', () => {
    expect(DEFAULT_MAX_GREETING_CHARS).toBe(50)
    expect(HARD_MAX_GREETING_CHARS).toBe(200)
    expect(MIN_MAX_GREETING_CHARS).toBe(1)
  })
})

describe('clampMaxChars', () => {
  it('区间内的整数原样返回', () => {
    expect(clampMaxChars(80)).toBe(80)
    expect(clampMaxChars(MIN_MAX_GREETING_CHARS)).toBe(1)
    expect(clampMaxChars(HARD_MAX_GREETING_CHARS)).toBe(200)
  })

  it('越界值钳到最近的边界', () => {
    expect(clampMaxChars(0)).toBe(1)
    expect(clampMaxChars(-10)).toBe(1)
    expect(clampMaxChars(300)).toBe(200)
  })

  it('小数四舍五入成整数', () => {
    expect(clampMaxChars(87.4)).toBe(87)
    expect(clampMaxChars(87.6)).toBe(88)
  })

  it('非数字与缺失值回落默认上限', () => {
    expect(clampMaxChars(Number.NaN)).toBe(DEFAULT_MAX_GREETING_CHARS)
    expect(clampMaxChars(undefined)).toBe(DEFAULT_MAX_GREETING_CHARS)
    expect(clampMaxChars(null)).toBe(DEFAULT_MAX_GREETING_CHARS)
    expect(clampMaxChars('120')).toBe(DEFAULT_MAX_GREETING_CHARS)
  })
})