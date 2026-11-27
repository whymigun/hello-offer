import type { CallLog, CapabilityConfig, Config } from '../types'
import { ApiError, readMessageContent, requestChat } from './ai'
import { resolveModelConfig } from '../utils/capability'

const VISION_TIMEOUT_MS = 60_000

const VISION_SYSTEM_PROMPT = `你是招聘信息提取助手。提取图片中的招聘 JD 正文，尽量保留原有的段落与换行结构。
忽略页面导航、广告、登录注册、按钮、推荐职位、页脚等与 JD 无关的内容。
只输出 JD 正文，不要加解释、标题前缀或代码块。
若图片中没有招聘信息，只输出：未识别到招聘信息`

const NO_JD_PATTERN = /^未识别到招聘信息[。.!！]?$/

export interface ExtractJdInput {
  main: Config
  visionConfig: CapabilityConfig | null
  imageDataUrl: string
  onCallLogged?: (log: CallLog) => void
}

export async function extractJdFromImage(input: ExtractJdInput): Promise<string> {
  const config = resolveModelConfig(input.main, input.visionConfig)

  let payload: unknown
  try {
    payload = await requestChat({
      config,
      kind: 'vision',
      temperature: 0.1,
      timeoutMs: VISION_TIMEOUT_MS,
      onCallLogged: input.onCallLogged,
      messages: [
        { role: 'system', content: VISION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: '请提取这张截图中的招聘信息。' },
            { type: 'image_url', image_url: { url: input.imageDataUrl, detail: 'high' } },
          ],
        },
      ],
    })
  } catch (error) {
    if (error instanceof ApiError && [400, 415, 422].includes(error.status ?? 0)) {
      throw new Error('当前识图模型不支持图片输入，请在「模型配置」中更换识图模型（如 qwen3.8-flash、deepseek-flash）')
    }
    throw error
  }

  const content = readMessageContent(payload)
  if (!content || NO_JD_PATTERN.test(content)) {
    throw new Error('未识别到招聘信息，请重新框选 JD 区域')
  }
  return content
}