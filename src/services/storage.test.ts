import { beforeEach, describe, expect, it } from 'vitest'
import { storage } from './storage'
import type { ApplicationRecord, CallLog, CapabilityConfig, CompanyProfile, Profile } from '../types'

const RECORD: ApplicationRecord = {
  id: 'r1',
  company: '示例科技',
  jobTitle: '前端工程师',
  greeting: '您好，我有5年React经验，方便聊聊吗？',
  skillId: 'greeting-default',
  createdAt: 1000,
  callLogIds: ['l1'],
}

const LOG: CallLog = {
  id: 'l1',
  kind: 'generate',
  ok: true,
  durationMs: 1200,
  promptTokens: 100,
  completionTokens: 50,
  createdAt: 1000,
}

const PROFILE: CompanyProfile = {
  name: '示例科技',
  summary: '示例科技主营业务为企业软件与数据服务。',
  sources: [{ title: '示例科技官网', url: 'https://example.com' }],
  updatedAt: 1000,
}

const VISION: CapabilityConfig = { model: 'qwen3.8-flash' }
const SEARCH_MODEL: CapabilityConfig = { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-flash' }

beforeEach(() => {
  localStorage.clear()
})

describe('storage 新键', () => {
  it('records 读写', async () => {
    await storage.saveRecords([RECORD])
    expect(await storage.getRecords()).toEqual([RECORD])
  })

  it('callLogs 读写', async () => {
    await storage.saveCallLogs([LOG])
    expect(await storage.getCallLogs()).toEqual([LOG])
  })

  it('companyProfiles 读写', async () => {
    await storage.saveCompanyProfiles([PROFILE])
    expect(await storage.getCompanyProfiles()).toEqual([PROFILE])
  })

  it('visionConfig 与 searchModelConfig 读写与移除', async () => {
    await storage.saveVisionConfig(VISION)
    await storage.saveSearchModelConfig(SEARCH_MODEL)
    expect(await storage.getVisionConfig()).toEqual(VISION)
    expect(await storage.getSearchModelConfig()).toEqual(SEARCH_MODEL)
    await storage.removeVisionConfig()
    await storage.removeSearchModelConfig()
    expect(await storage.getVisionConfig()).toBeNull()
    expect(await storage.getSearchModelConfig()).toBeNull()
  })

  it('清理旧博查 searchConfig', async () => {
    localStorage.setItem('searchConfig', JSON.stringify({ provider: 'bocha', apiKey: 'old-key' }))
    await storage.removeLegacySearchConfig()
    expect(localStorage.getItem('searchConfig')).toBeNull()
  })

  it('selectedSkillId 读写', async () => {
    await storage.saveSelectedSkillId('greeting-finance')
    expect(await storage.getSelectedSkillId()).toBe('greeting-finance')
  })

  it('greetingPrefs 读写', async () => {
    await storage.saveGreetingPrefs({ maxChars: 80 })
    expect(await storage.getGreetingPrefs()).toEqual({ maxChars: 80 })
  })

  it('profile 带简历来源信息可持久化', async () => {
    const profile: Profile = {
      resumeRaw: '简历原文',
      points: [{ id: 'p1', title: '前端', content: '八年经验', selected: true }],
      updatedAt: 1000,
      resumeSource: { kind: 'pdf', fileName: '李明轩-简历.pdf' },
    }
    await storage.saveProfile(profile)
    expect(await storage.getProfile()).toEqual(profile)
  })

  it('clearAll 清除全部新键', async () => {
    await storage.saveRecords([RECORD])
    await storage.saveCallLogs([LOG])
    await storage.saveCompanyProfiles([PROFILE])
    await storage.saveVisionConfig(VISION)
    await storage.saveSearchModelConfig(SEARCH_MODEL)
    await storage.saveSelectedSkillId('greeting-finance')
    await storage.saveGreetingPrefs({ maxChars: 120 })
    await storage.clearAll()
    expect(await storage.getRecords()).toBeNull()
    expect(await storage.getCallLogs()).toBeNull()
    expect(await storage.getCompanyProfiles()).toBeNull()
    expect(await storage.getVisionConfig()).toBeNull()
    expect(await storage.getSearchModelConfig()).toBeNull()
    expect(await storage.getSelectedSkillId()).toBeNull()
    expect(await storage.getGreetingPrefs()).toBeNull()
  })
})