import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { collectSources, fetchCompanySummary } from './search'
import { storage } from './storage'
import type { ResolvedModelConfig } from '../types'

const DEEPSEEK: ResolvedModelConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-flash',
  apiKey: 'sk-ds',
}

const QWEN: ResolvedModelConfig = {
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  model: 'qwen3.8-flash',
  apiKey: 'sk-qw',
}

const OTHER: ResolvedModelConfig = { baseUrl: 'https://api.example.com/v1', model: 'demo', apiKey: 'sk' }

const DEEPSEEK_PAYLOAD = {
  choices: [
    {
      message: {
        content: '示例科技主营企业软件与数据服务。',
        server_tool_calls: [
          {
            calls: [
              {
                sources: [
                  { title: '示例科技官网', url: 'https://example.com' },
                  { title: '重复来源', url: 'https://example.com' },
                ],
              },
            ],
          },
        ],
        annotations: [{ url_citation: { title: '行业新闻', url: 'https://news.example.com' } }],
      },
    },
  ],
}

interface FakeReply {
  status?: number
  content?: string
  payload?: unknown
}

function stubFetch(reply: FakeReply) {
  const fetchMock = vi.fn(async () => {
    const status = reply.status ?? 200
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => reply.payload ?? { choices: [{ message: { content: reply.content } }] },
    } as Response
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

describe('collectSources', () => {
  it('合并工具来源与引用标注，按 url 去重', () => {
    expect(collectSources(DEEPSEEK_PAYLOAD)).toEqual([
      { title: '示例科技官网', url: 'https://example.com' },
      { title: '行业新闻', url: 'https://news.example.com' },
    ])
  })

  it('结构异常时返回空数组', () => {
    expect(collectSources(null)).toEqual([])
    expect(collectSources({ choices: [] })).toEqual([])
  })
})

describe('fetchCompanySummary', () => {
  it('DeepSeek 携带联网搜索工具并解析摘要与来源', async () => {
    const fetchMock = stubFetch({ payload: DEEPSEEK_PAYLOAD })

    const result = await fetchCompanySummary({ config: DEEPSEEK, company: '示例科技' })

    expect(result.summary).toBe('示例科技主营企业软件与数据服务。')
    expect(result.sources).toHaveLength(2)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions')
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('deepseek-flash')
    expect(body.tools).toEqual([{ type: 'deepseek_web_search' }])
    expect(body.tool_choice).toBeUndefined()
    expect(body.messages[1].content).toContain('示例科技')
  })

  it('通义百炼开启 enable_search，兼容模式不返回来源', async () => {
    const fetchMock = stubFetch({ content: '示例科技主营企业软件。' })

    const result = await fetchCompanySummary({ config: QWEN, company: '示例科技' })

    expect(result).toEqual({ summary: '示例科技主营企业软件。', sources: [] })
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string)
    expect(body.enable_search).toBe(true)
    expect(body.tools).toBeUndefined()
  })

  it('不支持的厂商直接报错且不发请求', async () => {
    const fetchMock = stubFetch({ content: '不应被调用' })

    await expect(fetchCompanySummary({ config: OTHER, company: '示例科技' })).rejects.toThrow(
      '当前服务商暂不支持联网搜索',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('401 提示 Key 无效', async () => {
    stubFetch({ status: 401 })
    await expect(fetchCompanySummary({ config: DEEPSEEK, company: '示例科技' })).rejects.toThrow(
      'API Key 无效或无权限（HTTP 401）',
    )
  })

  it('DeepSeek 400 时提示改用 deepseek-flash 并带服务端提示', async () => {
    stubFetch({ status: 400, payload: { error: { message: 'tool not supported' } } })

    await expect(fetchCompanySummary({ config: DEEPSEEK, company: '示例科技' })).rejects.toThrow(
      /DeepSeek 联网搜索需要 deepseek-flash.*tool not supported/,
    )
  })

  it('429 提示稍后重试', async () => {
    stubFetch({ status: 429 })
    await expect(fetchCompanySummary({ config: DEEPSEEK, company: '示例科技' })).rejects.toThrow(
      '请求过于频繁，请稍后重试',
    )
  })

  it('摘要为空时提示更换联网查询模型', async () => {
    stubFetch({ content: '   ' })
    await expect(fetchCompanySummary({ config: QWEN, company: '示例科技' })).rejects.toThrow(
      '未获得公司信息，当前联网查询模型可能不支持联网搜索',
    )
  })

  it('调用写入 companyInfo 日志', async () => {
    stubFetch({ content: '示例科技主营企业软件。' })
    await fetchCompanySummary({ config: QWEN, company: '示例科技' })

    await vi.waitFor(async () => {
      const logs = await storage.getCallLogs()
      expect(logs).toHaveLength(1)
      expect(logs![0]).toMatchObject({ kind: 'companyInfo', ok: true })
    })
  })
})