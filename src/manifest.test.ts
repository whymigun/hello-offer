import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const manifest = JSON.parse(readFileSync(resolve(root, 'public/manifest.json'), 'utf8'))

describe('manifest 契约', () => {
  it('使用产品名「哈喽offer~」并声明工具栏标题', () => {
    expect(manifest.name).toBe('哈喽offer~')
    expect(manifest.action.default_title).toBe('哈喽offer~：显示 / 收起悬浮窗口')
    expect(manifest.description).toContain('求职打招呼助手')
  })

  it('使用 MV3，不常驻注入，改由 scripting 按需注入 content script', () => {
    expect(manifest.manifest_version).toBe(3)
    expect(manifest.content_scripts).toBeUndefined()
    expect(manifest.permissions).toContain('scripting')
  })

  it('声明存储与剪贴板权限、任意站点直连模型 API', () => {
    expect(manifest.permissions).toContain('storage')
    expect(manifest.permissions).toContain('clipboardWrite')
    expect(manifest.host_permissions).toEqual(['https://*/*', 'http://*/*'])
  })

  it('声明 activeTab，captureVisibleTab 只认 activeTab 或 <all_urls>', () => {
    expect(manifest.permissions).toContain('activeTab')
  })

  it('暴露 iframe 应用本体所需的资源', () => {
    const resources = manifest.web_accessible_resources[0].resources
    expect(resources).toContain('index.html')
    expect(resources).toContain('assets/*')
  })

  it('引用的脚本文件真实存在', () => {
    expect(existsSync(resolve(root, 'public/content.js'))).toBe(true)
    expect(existsSync(resolve(root, 'public/background.js'))).toBe(true)
    expect(manifest.background.service_worker).toBe('background.js')
  })

  it('声明工具栏与扩展页图标，且四档 PNG 真实存在', () => {
    for (const size of ['16', '32', '48', '128']) {
      const iconPath = `icons/icon-${size}.png`
      expect(manifest.icons[size]).toBe(iconPath)
      expect(manifest.action.default_icon[size]).toBe(iconPath)
      expect(existsSync(resolve(root, 'public', iconPath))).toBe(true)
    }
  })
})