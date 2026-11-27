import { describe, expect, it } from 'vitest'
import { reassemblePdfLines } from './pdfLines'

function item(str: string, x: number, y: number) {
  return { str, transform: [1, 0, 0, 1, x, y], height: 12, hasEOL: false }
}

describe('reassemblePdfLines', () => {
  it('同一行的文本块合并为一行，按 x 排序', () => {
    const items = [item('工程师', 100, 700), item('高级', 70, 700)]
    expect(reassemblePdfLines(items)).toBe('高级 工程师')
  })

  it('不同基线生成不同行，保持出现顺序', () => {
    const items = [item('教育背景', 40, 700), item('工作经历', 40, 682)]
    expect(reassemblePdfLines(items)).toBe('教育背景\n工作经历')
  })

  it('基线差异在容差内仍算同一行', () => {
    const items = [item('前端', 40, 700), item('工程师', 70, 702)]
    expect(reassemblePdfLines(items)).toBe('前端 工程师')
  })

  it('同一行的文本块被其他行穿插时仍归入同一行', () => {
    const items = [item('A', 10, 700), item('C', 10, 682), item('B', 60, 700)]
    expect(reassemblePdfLines(items)).toBe('A B\nC')
  })

  it('忽略缺少 transform 或 str 的项', () => {
    const items = [item('保留', 10, 700), { str: '无坐标' }, { transform: [1, 0, 0, 1, 10, 680] }, { str: 42, transform: [1, 0, 0, 1, 10, 680] }]
    expect(reassemblePdfLines(items)).toBe('保留')
  })

  it('空白文本块不产生空行', () => {
    const items = [item('第一段', 40, 700), item('   ', 40, 682), item('第二段', 40, 664)]
    expect(reassemblePdfLines(items)).toBe('第一段\n第二段')
  })

  it('行内多余空白被归一化并去除首尾空格', () => {
    const items = [item('  年  薪', 40, 700), item(' 30 万 ', 90, 700)]
    expect(reassemblePdfLines(items)).toBe('年 薪 30 万')
  })

  it('空输入返回空字符串', () => {
    expect(reassemblePdfLines([])).toBe('')
  })
})