import type { CallLog, CompanySource, ResolvedModelConfig } from '../types'
import { ApiError, readMessageContent, requestChat } from './ai'
import { detectSearchProvider } from '../utils/capability'

const SEARCH_TIMEOUT_MS = 90_000
const MAX_SOURCES = 5

const SUMMARY_SYSTEM_PROMPT = `你是企业信息助理。根据你联网检索到的公开信息，总结一家公司的主营业务。
要求：
1. 只依据检索结果，不编造、不补充未提到的信息
2. 信息不足或不确定时，明确说明公开信息有限，不要猜测
3. 总结控制在 300 字以内，宁可省略次要信息
4. 输出纯文本，不要标题、列表或解释`

const UNSUPPORTED_PROVIDER_MESSAGE =
  '当前服务商暂不支持联网搜索，请在「模型配置」中把联网查询模型换成 DeepSeek（deepseek-flash）或通义百炼（qwen3.8-flash）'

export interface CompanySummary {
  summary: string
  sources: CompanySource[]
}

interface SearchMessage {
  server_tool_calls?: unknown
  annotations?: unknown
}

export function collectSources(payload: unknown): CompanySource[] {
  const choices = (payload as { choices?: unknown } | null)?.choices
  if (!Array.isArray(choices) || choices.length === 0) return []
  const message = (choices[0] as { message?: unknown } | null)?.message as SearchMessage | undefined

  const found: CompanySource[] = []
  const push = (title: unknown, url: unknown) => {
    const sourceTitle = typeof title === 'string' ? title.trim() : ''
    const sourceUrl = typeof url === 'string' ? url.trim() : ''
    if (!sourceTitle || !sourceUrl || found.length >= MAX_SOURCES) return
    if (found.some((item) => item.url === sourceUrl)) return
    found.push({ title: sourceTitle, url: sourceUrl })
  }

  if (Array.isArray(message?.server_tool_calls)) {
    for (const call of message.server_tool_calls) {
      const innerCalls = (call as { calls?: unknown } | null)?.calls
      if (!Array.isArray(innerCalls)) continue
      for (const inner of innerCalls) {
        const sources = (inner as { sources?: unknown } | null)?.sources
        if (!Array.isArray(sources)) continue
        for (const source of sources) {
          push((source as { title?: unknown } | null)?.title, (source as { url?: unknown } | null)?.url)
        }
      }
    }
  }

  if (Array.isArray(message?.annotations)) {
    for (const annotation of message.annotations) {
      const citation = (annotation as { url_citation?: unknown } | null)?.url_citation
      push((citation as { title?: unknown } | null)?.title, (citation as { url?: unknown } | null)?.url)
    }
  }

  return found
}

export interface FetchCompanySummaryInput {
  config: ResolvedModelConfig
  company: string
  onCallLogged?: (log: CallLog) => void
}

export async function fetchCompanySummary(input: FetchCompanySummaryInput): Promise<CompanySummary> {
  const provider = detectSearchProvider(input.config.baseUrl)
  if (provider === 'unsupported') throw new Error(UNSUPPORTED_PROVIDER_MESSAGE)

  let payload: unknown
  try {
    payload = await requestChat({
      config: input.config,
      kind: 'companyInfo',
      temperature: 0.2,
      timeoutMs: SEARCH_TIMEOUT_MS,
      extras: provider === 'deepseek' ? { tools: [{ type: 'deepseek_web_search' }] } : { enable_search: true },
      onCallLogged: input.onCallLogged,
      messages: [
        { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
        { role: 'user', content: `请联网查询「${input.company}」的公开信息，总结其主营业务。` },
      ],
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      throw new Error('请求过于频繁，请稍后重试')
    }
    if (provider === 'deepseek' && error instanceof ApiError && [400, 422].includes(error.status ?? 0)) {
      const hint = error.serverMessage ? `（服务端提示：${error.serverMessage}）` : ''
      throw new Error(`DeepSeek 联网搜索需要 deepseek-flash 模型，且该 Key 需可用${hint}`)
    }
    throw error
  }

  const summary = readMessageContent(payload)
  if (!summary) {
    throw new Error('未获得公司信息，当前联网查询模型可能不支持联网搜索，请更换为 deepseek-flash 或 qwen3.8-flash')
  }

  return { summary, sources: provider === 'deepseek' ? collectSources(payload) : [] }
}