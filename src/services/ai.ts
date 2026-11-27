import type { CallKind, CallLog, Config, Point, ResolvedModelConfig, Skill } from '../types'
import { appendCallLog, createCallLog } from './callLog'
import { countChars } from '../utils/countChars'

export interface PointDraft {
  title: string
  content: string
}

export interface GenerateGreetingInput {
  config: Config
  points: Point[]
  jd: string
  skill: Skill
  maxChars: number
  onRetrying?: () => void
  onCallLogged?: (log: CallLog) => void
}

export type ChatContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'high' | 'low' | 'auto' } }

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string | ChatContentBlock[] }

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly serverMessage?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

interface UsageTokens {
  promptTokens?: number
  completionTokens?: number
}

const REQUEST_TIMEOUT_MS = 30_000

const EXTRACT_SYSTEM_PROMPT = `你是求职简历分析助手。从用户给出的简历全文中提炼 3~5 条核心竞争点，用于求职时向 HR 展示。
每条包含两部分：
- title：竞争点标题，不超过 15 字
- content：一句话说明，来自简历中的事实，不超过 40 字
只输出 JSON 数组，格式为：[{"title": "...", "content": "..."}]，不要输出任何其他文字。`

function resolveEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  return trimmed.endsWith('/chat/completions') ? trimmed : `${trimmed}/chat/completions`
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function extractUsage(payload: unknown): UsageTokens {
  const usage = (payload as { usage?: unknown } | null)?.usage
  const prompt = (usage as { prompt_tokens?: unknown } | null)?.prompt_tokens
  const completion = (usage as { completion_tokens?: unknown } | null)?.completion_tokens
  return {
    promptTokens: typeof prompt === 'number' ? prompt : undefined,
    completionTokens: typeof completion === 'number' ? completion : undefined,
  }
}

export function readMessageContent(payload: unknown): string | null {
  const choices = (payload as { choices?: unknown } | null)?.choices
  if (!Array.isArray(choices) || choices.length === 0) return null
  const message = (choices[0] as { message?: unknown } | null)?.message
  const content = (message as { content?: unknown } | null)?.content
  if (typeof content !== 'string') return null
  const trimmed = content.trim()
  return trimmed.length > 0 ? trimmed : null
}

async function readServerMessage(response: Response): Promise<string | undefined> {
  try {
    const payload = (await response.json()) as { error?: unknown; message?: unknown } | null
    const raw =
      typeof payload?.error === 'string'
        ? payload.error
        : (payload?.error as { message?: unknown } | null | undefined)?.message ?? payload?.message
    if (typeof raw !== 'string') return undefined
    const text = raw.trim()
    return text ? text.slice(0, 200) : undefined
  } catch {
    return undefined
  }
}

export interface RequestChatInput {
  config: ResolvedModelConfig | Config
  messages: ChatMessage[]
  kind: CallKind
  temperature?: number
  extras?: Record<string, unknown>
  timeoutMs?: number
  onCallLogged?: (log: CallLog) => void
}

export async function requestChat(input: RequestChatInput): Promise<unknown> {
  const startedAt = performance.now()
  let usage: UsageTokens | undefined
  let ok = false
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? REQUEST_TIMEOUT_MS)

  try {
    let response: Response
    try {
      response = await fetch(resolveEndpoint(input.config.baseUrl), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${input.config.apiKey}`,
        },
        body: JSON.stringify({
          model: input.config.model,
          messages: input.messages,
          ...(input.temperature === undefined ? {} : { temperature: input.temperature }),
          ...input.extras,
        }),
        signal: controller.signal,
      })
    } catch (error) {
      if (isAbortError(error)) throw new Error('请求超时，请检查网络后重试')
      throw new Error('网络请求失败，请检查接口地址与网络连接')
    } finally {
      clearTimeout(timer)
    }

    if (!response.ok) {
      const serverMessage = await readServerMessage(response)
      if (response.status === 401 || response.status === 403) {
        throw new ApiError(`API Key 无效或无权限（HTTP ${response.status}）`, response.status, serverMessage)
      }
      const hint = serverMessage ? `（服务端提示：${serverMessage}）` : ''
      throw new ApiError(`模型接口返回错误（HTTP ${response.status}）${hint}`, response.status, serverMessage)
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new Error('响应格式异常，请确认接口地址为 OpenAI 兼容接口')
    }

    usage = extractUsage(payload)
    ok = true
    return payload
  } finally {
    const log = createCallLog({
      kind: input.kind,
      ok,
      durationMs: Math.round(performance.now() - startedAt),
      ...(usage ?? {}),
    })
    input.onCallLogged?.(log)
    void appendCallLog(log)
  }
}

export async function chatCompletion(
  config: Config,
  messages: ChatMessage[],
  temperature: number,
  kind: CallKind,
  onCallLogged?: (log: CallLog) => void,
): Promise<string> {
  const payload = await requestChat({ config, messages, temperature, kind, onCallLogged })
  const content = readMessageContent(payload)
  if (content === null) throw new Error('响应格式异常，请确认接口地址为 OpenAI 兼容接口')
  return content
}

export function parsePointDrafts(content: string): PointDraft[] {
  const start = content.indexOf('[')
  const end = content.lastIndexOf(']')
  if (start === -1 || end <= start) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(content.slice(start, end + 1))
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []

  const drafts: PointDraft[] = []
  for (const item of parsed) {
    if (drafts.length >= 5) break
    if (!item || typeof item !== 'object') continue
    const rawTitle = (item as { title?: unknown }).title
    const rawContent = (item as { content?: unknown }).content
    const title = typeof rawTitle === 'string' ? rawTitle.trim() : ''
    const pointContent = typeof rawContent === 'string' ? rawContent.trim() : ''
    if (!title) continue
    drafts.push({ title, content: pointContent })
  }
  return drafts
}

export async function extractPoints(config: Config, resume: string): Promise<PointDraft[]> {
  if (countChars(resume) < 50) {
    throw new Error('简历内容过少，建议粘贴完整简历')
  }

  const content = await chatCompletion(
    config,
    [
      { role: 'system', content: EXTRACT_SYSTEM_PROMPT },
      { role: 'user', content: `简历全文如下：\n\n${resume.trim()}` },
    ],
    0.2,
    'extract',
  )

  const drafts = parsePointDrafts(content)
  if (drafts.length === 0) {
    throw new Error('未能提取出竞争点，请重试或换一种简历表述')
  }
  return drafts
}

export async function generateGreeting(input: GenerateGreetingInput): Promise<string> {
  const pointLines = input.points
    .map((point) => (point.content ? `- ${point.title}：${point.content}` : `- ${point.title}`))
    .join('\n')

  const messages: ChatMessage[] = [
    { role: 'system', content: input.skill.instructions },
    {
      role: 'user',
      content: `我的核心竞争点：\n${pointLines}\n\n目标岗位的招聘信息（JD）：\n${input.jd.trim()}\n\n请按技能要求，只输出一条不超过 ${input.maxChars} 字、可以直接发给 HR 的打招呼语，不要加引号、前缀或解释。`,
    },
  ]

  const first = await chatCompletion(input.config, messages, 0.7, 'generate', input.onCallLogged)
  if (countChars(first) <= input.maxChars) return first

  input.onRetrying?.()
  const retryMessages: ChatMessage[] = [
    ...messages,
    { role: 'assistant', content: first },
    {
      role: 'user',
      content: `这条打招呼语有 ${countChars(first)} 字，超过 ${input.maxChars} 字上限。请在保留核心匹配点的前提下重写，必须不超过 ${input.maxChars} 字。只输出重写后的打招呼语，不要解释。`,
    },
  ]
  return chatCompletion(input.config, retryMessages, 0.3, 'retry', input.onCallLogged)
}