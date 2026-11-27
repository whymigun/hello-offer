import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractJdFromImage } from './vision'
import { storage } from './storage'
import type { Config } from '../types'

const MAIN: Config = {
  baseUrl: 'https://api.example.com/v1',
  model: 'main-model',
  apiKey: 'sk-main',
}

const IMAGE = 'data:image/png;base64,abc'

interface FakeReply {
  status?: number
  content?: string
  errorPayload?: unknown
}

function stubFetch(reply: FakeReply) {
  const fetchMock = vi.fn(async () => {
    const status = reply.status ?? 200
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => reply.errorPayload ?? { choices: [{ message: { content: reply.content } }] },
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

describe('extractJdFromImage', () => {
  it('按 OpenAI 图片消息块发送截图，并返回提取文本', async () => {
    const fetchMock = stubFetch({ content: '  负责中台前端开发，要求 3 年 React 经验。  ' })

    const text = await extractJdFromImage({ main: MAIN, visionConfig: null, imageDataUrl: IMAGE })

    expect(text).toBe('负责中台前端开发，要求 3 年 React 经验。')
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe(MAIN.model)
    expect(body.messages[1].content).toEqual([
      { type: 'text', text: '请提取这张截图中的招聘信息。' },
      { type: 'image_url', image_url: { url: IMAGE, detail: 'high' } },
    ])
  })

  it('识图配置逐字段继承主配置', async () => {
    const fetchMock = stubFetch({ content: 'JD 正文' })

    await extractJdFromImage({
      main: MAIN,
      visionConfig: { baseUrl: 'https://vision.example.com/v1', model: 'vision-model' },
      imageDataUrl: IMAGE,
    })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://vision.example.com/v1/chat/completions')
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('vision-model')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-main')
  })

  it('模型不支持图片输入时提示更换识图模型', async () => {
    stubFetch({ status: 400, errorPayload: { error: { message: 'image input not supported' } } })

    await expect(extractJdFromImage({ main: MAIN, visionConfig: null, imageDataUrl: IMAGE })).rejects.toThrow(
      '当前识图模型不支持图片输入，请在「模型配置」中更换识图模型（如 qwen3.8-flash、deepseek-flash）',
    )
  })

  it('图片中无招聘信息时提示重新框选', async () => {
    stubFetch({ content: '未识别到招聘信息。' })

    await expect(extractJdFromImage({ main: MAIN, visionConfig: null, imageDataUrl: IMAGE })).rejects.toThrow(
      '未识别到招聘信息，请重新框选 JD 区域',
    )
  })

  it('调用写入 vision 日志', async () => {
    stubFetch({ content: 'JD 正文' })
    await extractJdFromImage({ main: MAIN, visionConfig: null, imageDataUrl: IMAGE })

    await vi.waitFor(async () => {
      const logs = await storage.getCallLogs()
      expect(logs).toHaveLength(1)
      expect(logs![0]).toMatchObject({ kind: 'vision', ok: true })
    })
  })
})