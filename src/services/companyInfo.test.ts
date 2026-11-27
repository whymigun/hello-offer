import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCompanyProfile } from './companyInfo'
import { storage } from './storage'
import type { CompanyProfile, ResolvedModelConfig } from '../types'

const CONFIG: ResolvedModelConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-flash',
  apiKey: 'sk-test',
}

const PAYLOAD = {
  choices: [
    {
      message: {
        content: '示例科技主营企业软件与数据服务。',
        server_tool_calls: [{ calls: [{ sources: [{ title: '示例科技官网', url: 'https://example.com' }] }] }],
      },
    },
  ],
}

function stubFetch(payloads: unknown[]) {
  const queue = [...payloads]
  const fetchMock = vi.fn(async () => {
    const payload = queue.shift()
    if (payload === undefined) throw new Error('fetch 调用次数超出预期')
    return { ok: true, status: 200, json: async () => payload } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getCompanyProfile', () => {
  it('命中缓存时直接返回，不发请求', async () => {
    const cached: CompanyProfile = { name: '示例 科技', summary: '缓存摘要', sources: [], updatedAt: 1 }
    await storage.saveCompanyProfiles([cached])
    const fetchMock = stubFetch([])

    const profile = await getCompanyProfile({ company: ' 示例   科技 ', config: CONFIG })

    expect(profile).toEqual(cached)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('未命中时单次联网调用并写入缓存', async () => {
    const fetchMock = stubFetch([PAYLOAD])

    const profile = await getCompanyProfile({ company: '示例科技', config: CONFIG })

    expect(profile.name).toBe('示例科技')
    expect(profile.summary).toBe('示例科技主营企业软件与数据服务。')
    expect(profile.sources).toEqual([{ title: '示例科技官网', url: 'https://example.com' }])
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions')
    const body = JSON.parse(init.body as string)
    expect(body.tools).toEqual([{ type: 'deepseek_web_search' }])
    expect(body.messages[0].content).toContain('300 字')
    expect(body.messages[1].content).toContain('示例科技')

    const saved = await storage.getCompanyProfiles()
    expect(saved).toHaveLength(1)
  })

  it('forceRefresh 绕过缓存重新查询', async () => {
    await storage.saveCompanyProfiles([{ name: '示例科技', summary: '缓存摘要', sources: [], updatedAt: 1 }])
    const fetchMock = stubFetch([PAYLOAD])

    const profile = await getCompanyProfile({ company: '示例科技', config: CONFIG, forceRefresh: true })

    expect(profile.summary).toBe('示例科技主营企业软件与数据服务。')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('摘要为空时报错且不写入缓存', async () => {
    stubFetch([{ choices: [{ message: { content: '' } }] }])

    await expect(getCompanyProfile({ company: '无名公司', config: CONFIG })).rejects.toThrow('未获得公司信息')
    expect(await storage.getCompanyProfiles()).toBeNull()
  })
})