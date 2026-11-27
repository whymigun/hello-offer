import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')
const content = readFileSync(resolve(process.cwd(), 'public/content.js'), 'utf8')
const widgetShell = readFileSync(resolve(process.cwd(), 'src/components/WidgetShell.tsx'), 'utf8')

describe('暖橙主题', () => {
  it('styles.css 声明与图标同色系的主题 token', () => {
    for (const token of [
      '--bg: #faf5ef',
      '--panel: #fffdfb',
      '--ink: #2b2119',
      '--line: #efe3d6',
      '--accent: #f2700c',
      '--accent-soft: #fff2e6',
      '--accent-ink: #c2410c',
      '--primary: #e8590c',
      '--brand: linear-gradient(135deg, #ff9b3d, #f2700c)',
      '--radius: 14px',
    ]) {
      expect(styles).toContain(token)
    }
  })

  it('应用样式、页内壳与 dev 外壳不残留旧紫蓝主色', () => {
    for (const source of [styles, content, widgetShell]) {
      expect(source.toLowerCase()).not.toContain('#4f63f0')
      expect(source.toLowerCase()).not.toContain('#8b5cf6')
    }
  })

  it('页内悬浮壳与 dev 外壳都使用暖橙猫头', () => {
    expect(content).toContain('linear-gradient(135deg, #ff9b3d, #f2700c)')
    expect(content).toContain('stroke="#c2410c"')
    expect(widgetShell).toContain('stroke="#c2410c"')
  })
})