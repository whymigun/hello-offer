import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const patterns = readFileSync(resolve(process.cwd(), '.gitignore'), 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'))

describe('.gitignore 发布防护', () => {
  it('忽略依赖、构建与测试产物', () => {
    for (const rule of ['node_modules/', 'dist/', 'coverage/', '*.tsbuildinfo']) {
      expect(patterns).toContain(rule)
    }
  })

  it('忽略本地配置、日志与 Qoder 站点描述文件', () => {
    for (const rule of ['.env', '.env.*', '*.local', '*.log', '*.qoder.site', '.qoder/']) {
      expect(patterns).toContain(rule)
    }
  })

  it('内部设计资料本地保留，不随仓库发布', () => {
    expect(patterns).toContain('docs/superpowers/')
  })

  it('忽略本机数据库、证书与扩展打包文件', () => {
    for (const rule of ['*.sqlite', '*.db', '*.pem', '*.key', '*.crx']) {
      expect(patterns).toContain(rule)
    }
  })
})