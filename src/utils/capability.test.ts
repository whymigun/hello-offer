import { describe, expect, it } from 'vitest'
import { detectSearchProvider, normalizeCapabilityConfig, resolveModelConfig } from './capability'

const MAIN = { baseUrl: 'https://api.example.com/v1', model: 'main-model', apiKey: 'sk-main' }

describe('normalizeCapabilityConfig', () => {
  it('trim 各字段，全空返回 null', () => {
    expect(normalizeCapabilityConfig({ baseUrl: ' https://a.com ', model: ' m ', apiKey: ' k ' })).toEqual({
      baseUrl: 'https://a.com',
      model: 'm',
      apiKey: 'k',
    })
    expect(normalizeCapabilityConfig({ baseUrl: '  ', model: '', apiKey: ' ' })).toBeNull()
  })
})

describe('resolveModelConfig', () => {
  it('逐字段继承主配置', () => {
    expect(resolveModelConfig(MAIN, null)).toEqual(MAIN)
    expect(resolveModelConfig(MAIN, { model: 'vision-model' })).toEqual({
      baseUrl: MAIN.baseUrl,
      model: 'vision-model',
      apiKey: MAIN.apiKey,
    })
    expect(resolveModelConfig(MAIN, { baseUrl: 'https://b.com', apiKey: 'sk-b' })).toEqual({
      baseUrl: 'https://b.com',
      model: MAIN.model,
      apiKey: 'sk-b',
    })
  })
})

describe('detectSearchProvider', () => {
  it('识别 DeepSeek 与通义域名', () => {
    expect(detectSearchProvider('https://api.deepseek.com/v1')).toBe('deepseek')
    expect(detectSearchProvider('https://dashscope.aliyuncs.com/compatible-mode/v1')).toBe('qwen')
    expect(detectSearchProvider('https://api.example.com/v1')).toBe('unsupported')
    expect(detectSearchProvider('not-a-url')).toBe('unsupported')
  })
})