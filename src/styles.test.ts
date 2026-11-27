import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')

function rule(selector: string): string {
  return css.match(new RegExp(`\\${selector}\\s*\\{[^}]*\\}`))?.[0] ?? ''
}

describe('弹窗高度约束', () => {
  it('以所在容器高度为界，避免高内容弹窗底部被悬浮窗口裁掉', () => {
    const modal = rule('.modal')
    expect(modal).toContain('max-height: 100%')
    expect(modal).not.toContain('90vh')
  })
})