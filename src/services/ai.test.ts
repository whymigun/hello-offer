import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractPoints, generateGreeting, parsePointDrafts } from './ai'
import { storage } from './storage'
import { DEFAULT_SKILL, SKILLS } from '../skills'
import type { CallLog, Config, Point } from '../types'
import { countChars, DEFAULT_MAX_GREETING_CHARS } from '../utils/countChars'

const CONFIG: Config = {
  baseUrl: 'https://api.example.com/v1/',
  model: 'demo-model',
  apiKey: 'sk-test',
}

const LONG_RESUME =
  '这是一段足够长的简历内容，包含多年工作经验与项目经历，负责过中台系统、组件库建设与性能优化，也带过小团队，用于测试提取逻辑是否正常工作。'.repeat(
    2,
  )

const POINTS: Point[] = [
  { id: 'p1', title: '5年React经验', content: '主导过千万级用户中台', selected: true },
  { id: 'p2', title: '组件库建设', content: '自研 40+ 组件', selected: true },
  { id: 'p3', title: '未勾选的点', content: '', selected: false },
]

const JD = '负责中台前端开发，要求 3 年以上 React 经验。'

interface FakeReply {
  status?: number
  content?: string
  error?: Error
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

function stubFetch(replies: FakeReply[]) {
  const queue = [...replies]
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    const reply = queue.shift()
    if (!reply) throw new Error('fetch 调用次数超出预期')
    if (reply.error) throw reply.error
    const status = reply.status ?? 200
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({ choices: [{ message: { content: reply.content } }], usage: reply.usage }),
    } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function abortError(): Error {
  const error = new Error('The operation was aborted')
  error.name = 'AbortError'
  return error
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('parsePointDrafts', () => {
  it('从带代码围栏和前后说明的响应中提取 JSON 数组', () => {
    const content = '好的，结果如下：\n```json\n[{"title":"A","content":"a"},{"title":"B","content":"b"}]\n```\n希望有帮助'
    expect(parsePointDrafts(content)).toEqual([
      { title: 'A', content: 'a' },
      { title: 'B', content: 'b' },
    ])
  })

  it('最多保留 5 条，跳过缺少标题的非法项', () => {
    const items = Array.from({ length: 8 }, (_, index) => ({
      title: `点${index}`,
      content: `内容${index}`,
    }))
    const content = JSON.stringify([...items.slice(0, 3), { title: '', content: '无标题' }, ...items.slice(3)])
    const drafts = parsePointDrafts(content)
    expect(drafts).toHaveLength(5)
    expect(drafts.every((draft) => draft.title.length > 0)).toBe(true)
  })

  it('没有 JSON 数组时返回空数组', () => {
    expect(parsePointDrafts('抱歉，我无法完成')).toEqual([])
    expect(parsePointDrafts('[不是合法 JSON]')).toEqual([])
  })
})

describe('extractPoints', () => {
  it('简历过短时直接报错，不发起请求', async () => {
    const fetchMock = stubFetch([])
    await expect(extractPoints(CONFIG, '太短了')).rejects.toThrow('简历内容过少')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('按 OpenAI 兼容协议发起请求并解析出竞争点', async () => {
    const fetchMock = stubFetch([
      { content: '```json\n[{"title":"5年React","content":"主导中台建设"},{"title":"组件库","content":"自研 40+ 组件"}]\n```' },
    ])

    const drafts = await extractPoints(CONFIG, LONG_RESUME)

    expect(drafts).toEqual([
      { title: '5年React', content: '主导中台建设' },
      { title: '组件库', content: '自研 40+ 组件' },
    ])

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.example.com/v1/chat/completions')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test')
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('demo-model')
    expect(body.messages[1].content).toContain('简历全文如下')
  })

  it('模型未返回可用 JSON 时提示格式异常', async () => {
    stubFetch([{ content: '这是一段没有 JSON 的自由文本' }])
    await expect(extractPoints(CONFIG, LONG_RESUME)).rejects.toThrow('未能提取出竞争点')
  })

  it('接口返回 401 时提示 Key 无效', async () => {
    stubFetch([{ status: 401 }])
    await expect(extractPoints(CONFIG, LONG_RESUME)).rejects.toThrow('API Key 无效或无权限（HTTP 401）')
  })

  it('非 2xx 且响应含 error.message 时追加服务端提示', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'upstream overloaded' } }),
    })) as unknown as typeof fetch
    vi.stubGlobal('fetch', fetchMock)

    await expect(extractPoints(CONFIG, LONG_RESUME)).rejects.toThrow(
      '模型接口返回错误（HTTP 500）（服务端提示：upstream overloaded）',
    )
  })
})

describe('generateGreeting', () => {
  const SHORT = '您好，我5年React经验主导过千万级中台，与岗位要求匹配，方便聊聊吗？'
  const LONG =
    '您好！看到贵司在招聘前端工程师，我拥有5年React开发经验，主导过千万级用户的中台项目，熟悉组件库建设，与岗位要求高度匹配，希望能进一步沟通！'

  function input(overrides: Partial<Parameters<typeof generateGreeting>[0]> = {}) {
    return {
      config: CONFIG,
      points: POINTS.filter((point) => point.selected),
      jd: JD,
      skill: DEFAULT_SKILL,
      maxChars: DEFAULT_MAX_GREETING_CHARS,
      ...overrides,
    }
  }

  it('首轮请求就带上自定义字数上限，技能文本不再自带数字', async () => {
    const finance = SKILLS.find((skill) => skill.id === 'greeting-finance')!
    const fetchMock = stubFetch([{ content: SHORT }])

    await generateGreeting(input({ skill: finance, maxChars: 90 }))

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string)
    expect(body.messages[0].content).not.toContain('50 字')
    expect(body.messages[1].content).toContain('不超过 90 字')
  })

  it('自定义上限放宽后，原本超 50 字的招呼语首轮即通过', async () => {
    const fetchMock = stubFetch([{ content: LONG }])
    const onRetrying = vi.fn()

    const text = await generateGreeting(input({ maxChars: 120, onRetrying }))

    expect(countChars(LONG)).toBeGreaterThan(DEFAULT_MAX_GREETING_CHARS)
    expect(countChars(LONG)).toBeLessThanOrEqual(120)
    expect(text).toBe(LONG)
    expect(onRetrying).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('自定义上限收紧后，重试提示按该上限改写', async () => {
    const fetchMock = stubFetch([{ content: LONG }, { content: SHORT }])
    const onRetrying = vi.fn()

    await generateGreeting(input({ maxChars: 40, onRetrying }))

    expect(onRetrying).toHaveBeenCalledTimes(1)
    const [, retryInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    const retryBody = JSON.parse(retryInit.body as string)
    expect(retryBody.messages.at(-1).content).toContain('超过 40 字上限')
    expect(retryBody.messages.at(-1).content).toContain('必须不超过 40 字')
  })

  it('一次通过的招呼语直接返回，不触发重试', async () => {
    const fetchMock = stubFetch([{ content: SHORT }])
    const onRetrying = vi.fn()

    const text = await generateGreeting(input({ onRetrying }))

    expect(text).toBe(SHORT)
    expect(countChars(text)).toBeLessThanOrEqual(DEFAULT_MAX_GREETING_CHARS)
    expect(onRetrying).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('使用技能说明作为系统提示，组装勾选竞争点与 JD', async () => {
    const fetchMock = stubFetch([{ content: SHORT }])
    await generateGreeting(input())

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string)
    expect(body.messages[0]).toEqual({ role: 'system', content: DEFAULT_SKILL.instructions })
    expect(body.messages[1].content).toContain('5年React经验')
    expect(body.messages[1].content).not.toContain('未勾选的点')
    expect(body.messages[1].content).toContain(JD)
  })

  it('首轮超字时自动带强约束重试一次，返回重试结果', async () => {
    const fetchMock = stubFetch([{ content: LONG }, { content: SHORT }])
    const onRetrying = vi.fn()

    const text = await generateGreeting(input({ onRetrying }))

    expect(countChars(LONG)).toBeGreaterThan(DEFAULT_MAX_GREETING_CHARS)
    expect(onRetrying).toHaveBeenCalledTimes(1)
    expect(text).toBe(SHORT)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const [, retryInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    const retryBody = JSON.parse(retryInit.body as string)
    expect(retryBody.messages.at(-2)).toEqual({ role: 'assistant', content: LONG })
    expect(retryBody.messages.at(-1).content).toContain('超过 50 字')
  })

  it('重试后仍超字时照常返回，交回界面兜底', async () => {
    stubFetch([{ content: LONG }, { content: LONG + '再补一句' }])
    const text = await generateGreeting(input())
    expect(countChars(text)).toBeGreaterThan(DEFAULT_MAX_GREETING_CHARS)
  })

  it('网络错误与超时都给出可读提示', async () => {
    stubFetch([{ error: new TypeError('Failed to fetch') }])
    await expect(generateGreeting(input())).rejects.toThrow('网络请求失败')

    stubFetch([{ error: abortError() }])
    await expect(generateGreeting(input())).rejects.toThrow('请求超时')

    stubFetch([{ status: 500 }])
    await expect(generateGreeting(input())).rejects.toThrow('模型接口返回错误（HTTP 500）')
  })

  it('baseUrl 以 /chat/completions 结尾时不重复拼接', async () => {
    const fetchMock = stubFetch([{ content: SHORT }])
    await generateGreeting(input({ config: { ...CONFIG, baseUrl: 'https://api.example.com/v1/chat/completions' } }))
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.com/v1/chat/completions')
  })

  it('通过 onCallLogged 记录 token 与耗时', async () => {
    stubFetch([{ content: SHORT, usage: { prompt_tokens: 120, completion_tokens: 30 } }])
    const logs: CallLog[] = []

    await generateGreeting(input({ onCallLogged: (log) => logs.push(log) }))

    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ kind: 'generate', ok: true, promptTokens: 120, completionTokens: 30 })
    expect(logs[0].durationMs).toBeGreaterThanOrEqual(0)
  })

  it('超字重试时分别记录 generate 与 retry 两次调用', async () => {
    stubFetch([
      { content: LONG, usage: { prompt_tokens: 100, completion_tokens: 40 } },
      { content: SHORT, usage: { prompt_tokens: 130, completion_tokens: 20 } },
    ])
    const logs: CallLog[] = []

    await generateGreeting(input({ onCallLogged: (log) => logs.push(log) }))

    expect(logs.map((log) => log.kind)).toEqual(['generate', 'retry'])
    expect(logs.every((log) => log.ok)).toBe(true)
  })

  it('失败调用也记录 ok=false', async () => {
    stubFetch([{ status: 500 }])
    const logs: CallLog[] = []

    await expect(generateGreeting(input({ onCallLogged: (log) => logs.push(log) }))).rejects.toThrow(
      '模型接口返回错误（HTTP 500）',
    )

    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ kind: 'generate', ok: false })
  })

  it('usage 缺失时 token 字段为 undefined', async () => {
    stubFetch([{ content: SHORT }])
    const logs: CallLog[] = []

    await generateGreeting(input({ onCallLogged: (log) => logs.push(log) }))

    expect(logs[0].promptTokens).toBeUndefined()
    expect(logs[0].completionTokens).toBeUndefined()
  })

  it('调用日志写入本地存储', async () => {
    stubFetch([{ content: SHORT, usage: { prompt_tokens: 10, completion_tokens: 5 } }])

    await generateGreeting(input())

    await vi.waitFor(async () => {
      const saved = await storage.getCallLogs()
      expect(saved).toHaveLength(1)
      expect(saved![0]).toMatchObject({ kind: 'generate', ok: true, promptTokens: 10, completionTokens: 5 })
    })
  })
})