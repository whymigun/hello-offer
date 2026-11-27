import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RecordsDialog from './RecordsDialog'
import { storage } from '../services/storage'
import type { ApplicationRecord, CallLog, CompanyProfile, ResolvedModelConfig } from '../types'

const DEEPSEEK: ResolvedModelConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-flash',
  apiKey: 'sk-search',
}

const UNSUPPORTED: ResolvedModelConfig = {
  baseUrl: 'https://api.example.com/v1',
  model: 'demo-model',
  apiKey: 'sk-test',
}

const RECORD_OLD: ApplicationRecord = {
  id: 'r1',
  company: '老公司',
  greeting: '您好，老公司的招呼语',
  skillId: 'greeting-default',
  createdAt: 1000,
  callLogIds: ['l1'],
}

const RECORD_NEW: ApplicationRecord = {
  id: 'r2',
  company: '新公司',
  jobTitle: '前端工程师',
  greeting: '您好，新公司的招呼语',
  skillId: 'greeting-default',
  createdAt: 2000,
  callLogIds: ['l2'],
}

const LOG_1: CallLog = {
  id: 'l1',
  kind: 'generate',
  ok: true,
  durationMs: 1500,
  promptTokens: 100,
  completionTokens: 50,
  createdAt: 1000,
}

const LOG_2: CallLog = {
  id: 'l2',
  kind: 'retry',
  ok: true,
  durationMs: 2500,
  promptTokens: 200,
  completionTokens: 80,
  createdAt: 2000,
}

beforeEach(async () => {
  localStorage.clear()
  await storage.saveRecords([RECORD_OLD, RECORD_NEW])
  await storage.saveCallLogs([LOG_1, LOG_2])
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function stubFetch(payloads: unknown[]) {
  const queue = [...payloads]
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    const payload = queue.shift()
    if (payload === undefined) throw new Error('fetch 调用次数超出预期')
    return { ok: true, status: 200, json: async () => payload } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const SEARCH_PAYLOAD = {
  choices: [
    {
      message: {
        content: '新公司主营企业软件与数据服务，客户覆盖制造业与零售业。',
        server_tool_calls: [
          {
            calls: [
              {
                sources: [
                  { title: '新公司官网', url: 'https://example.com' },
                  { title: '新公司介绍', url: 'https://example.com/about' },
                ],
              },
            ],
          },
        ],
      },
    },
  ],
}

const SEARCH_PAYLOAD_NO_SOURCES = {
  choices: [{ message: { content: '公开信息有限，暂未查到明确的主营业务描述。' } }],
}

describe('RecordsDialog', () => {
  it('展示统计并按时间倒序列出记录，可展开与删除', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    expect(await screen.findByText(/调用 2 次/)).toBeInTheDocument()
    expect(screen.getByText(/430 tokens/)).toBeInTheDocument()
    expect(screen.getByText(/平均 2\.0s/)).toBeInTheDocument()

    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('新公司')
    expect(items[1]).toHaveTextContent('老公司')

    await user.click(within(items[0]).getByRole('button', { name: /前端工程师/ }))
    expect(screen.getByText('您好，新公司的招呼语')).toBeInTheDocument()
    expect(screen.getByText(/超字重试/)).toBeInTheDocument()
    expect(screen.getByText(/280 tokens/)).toBeInTheDocument()

    await user.click(within(items[1]).getByRole('button', { name: '删除' }))

    expect(confirmSpy).toHaveBeenCalled()
    expect(screen.queryByText('老公司')).not.toBeInTheDocument()
    const saved = await storage.getRecords()
    expect(saved).toHaveLength(1)
    expect(saved![0].id).toBe('r2')
    confirmSpy.mockRestore()
  })

  it('有调用缺少 usage 时给出说明', async () => {
    await storage.saveCallLogs([
      LOG_1,
      { id: 'l3', kind: 'generate', ok: true, durationMs: 500, createdAt: 3000 },
    ])
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)
    expect(await screen.findByText(/部分调用未返回 usage/)).toBeInTheDocument()
  })

  it('识图调用在记录里标记为「识图提取」', async () => {
    await storage.saveRecords([{ ...RECORD_NEW, callLogIds: ['l1', 'l3'] }])
    await storage.saveCallLogs([
      LOG_1,
      { id: 'l3', kind: 'vision', ok: true, durationMs: 900, promptTokens: 210, completionTokens: 40, createdAt: 3000 },
    ])
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: /前端工程师/ }))
    expect(screen.getByText(/识图提取/)).toBeInTheDocument()
  })

  it('就地改名后按新名称查询公司信息，旧名称缓存保留但不展示', async () => {
    await storage.saveCompanyProfiles([
      { name: '新公司', summary: '旧名称下的缓存摘要', sources: [], updatedAt: 1000 },
    ])
    const fetchMock = stubFetch([SEARCH_PAYLOAD])
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: '修改公司名称：新公司' }))

    const input = screen.getByLabelText('公司名称')
    await user.clear(input)
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled()
    await user.type(input, '星海科技')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(await screen.findByText('星海科技')).toBeInTheDocument()
    expect(screen.queryByText('新公司')).not.toBeInTheDocument()
    const savedRecords = await storage.getRecords()
    expect(savedRecords?.find((record) => record.id === 'r2')?.company).toBe('星海科技')

    const renamedItem = screen.getAllByRole('listitem')[0]
    await user.click(within(renamedItem).getByRole('button', { name: '查询公司信息' }))

    expect(await screen.findByText('新公司主营企业软件与数据服务，客户覆盖制造业与零售业。')).toBeInTheDocument()
    expect(screen.queryByText('旧名称下的缓存摘要')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.stringify(init.body)).toContain('星海科技')
    const profiles = await storage.getCompanyProfiles()
    expect(profiles?.some((profile) => profile.name === '星海科技')).toBe(true)
    expect(profiles?.some((profile) => profile.name === '新公司')).toBe(true)
  })
})

describe('RecordsDialog 公司信息', () => {
  it('缓存命中时直接展示，不发请求', async () => {
    const cached: CompanyProfile = {
      name: '新公司',
      summary: '缓存中的主营业务摘要',
      sources: [{ title: '新公司官网', url: 'https://example.com' }],
      updatedAt: 1000,
    }
    await storage.saveCompanyProfiles([cached])
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: '公司信息' }))

    expect(screen.getByText('缓存中的主营业务摘要')).toBeInTheDocument()
    expect(screen.getByText('主营业务')).toBeInTheDocument()
    expect(screen.queryByText(/\/300/)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('未命中时通过 DeepSeek 联网总结一次，写入缓存并展示来源', async () => {
    const fetchMock = stubFetch([SEARCH_PAYLOAD, SEARCH_PAYLOAD])
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: '查询公司信息' }))

    expect(await screen.findByText('新公司主营企业软件与数据服务，客户覆盖制造业与零售业。')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions')
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('deepseek-flash')
    expect(body.tools).toEqual([{ type: 'deepseek_web_search' }])
    expect(screen.getByRole('link', { name: '新公司官网' })).toHaveAttribute('href', 'https://example.com')

    const saved = await storage.getCompanyProfiles()
    expect(saved).toHaveLength(1)
    expect(saved![0].name).toBe('新公司')
    expect(saved![0].sources).toHaveLength(2)

    await user.click(within(items[0]).getByRole('button', { name: '重新查询' }))
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('联网查询未返回来源时不展示来源列表', async () => {
    stubFetch([SEARCH_PAYLOAD_NO_SOURCES])
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: '查询公司信息' }))

    expect(await screen.findByText('公开信息有限，暂未查到明确的主营业务描述。')).toBeInTheDocument()
    expect(document.querySelector('.source-list')).toBeNull()
  })

  it('不支持联网搜索的服务商提示切换模型，且不发请求', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={UNSUPPORTED} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: '查询公司信息' }))

    expect(await screen.findByText(/当前服务商暂不支持联网搜索/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await storage.getCompanyProfiles()).toBeNull()
  })

  it('查询失败展示错误横幅与重试', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<RecordsDialog searchModelConfig={DEEPSEEK} onClose={() => {}} />)

    const items = await screen.findAllByRole('listitem')
    await user.click(within(items[0]).getByRole('button', { name: '查询公司信息' }))

    expect(await screen.findByText(/网络请求失败/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument()
    expect(await storage.getCompanyProfiles()).toBeNull()
  })
})