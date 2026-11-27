import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { captureJdImage, isCaptureSupported } from './jdCapture'

type Listener = (message: unknown) => void

const listeners: Listener[] = []
const sendMessage = vi.fn()

beforeEach(() => {
  listeners.length = 0
  sendMessage.mockReset()
  sendMessage.mockResolvedValue(undefined)
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'test-extension',
      sendMessage,
      onMessage: {
        addListener: (listener: Listener) => listeners.push(listener),
        removeListener: (listener: Listener) => {
          const index = listeners.indexOf(listener)
          if (index >= 0) listeners.splice(index, 1)
        },
      },
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function lastRequestId(): string {
  const message = sendMessage.mock.calls.at(-1)?.[0] as { requestId?: string } | undefined
  if (!message?.requestId) throw new Error('未发送截图请求')
  return message.requestId
}

describe('isCaptureSupported', () => {
  it('顶层页面不支持截图流程', () => {
    expect(isCaptureSupported()).toBe(false)
  })

  it('没有扩展运行时时不支持', () => {
    vi.stubGlobal('chrome', undefined)
    expect(isCaptureSupported()).toBe(false)
  })
})

describe('captureJdImage', () => {
  it('发送截图请求并解析裁剪后的 dataUrl', async () => {
    const promise = captureJdImage()
    const requestId = lastRequestId()
    expect(sendMessage).toHaveBeenCalledWith({ type: 'jd-capture-request', requestId })

    listeners[0]({ type: 'jd-capture-result', requestId, dataUrl: 'data:image/png;base64,CROP' })

    await expect(promise).resolves.toBe('data:image/png;base64,CROP')
    expect(listeners).toHaveLength(0)
  })

  it('忽略 requestId 不匹配的结果', async () => {
    const promise = captureJdImage()
    const requestId = lastRequestId()

    listeners[0]({ type: 'jd-capture-result', requestId: 'other', dataUrl: 'data:image/png;base64,WRONG' })
    listeners[0]({ type: 'jd-capture-result', requestId, dataUrl: 'data:image/png;base64,RIGHT' })

    await expect(promise).resolves.toBe('data:image/png;base64,RIGHT')
  })

  it('用户取消时返回 null', async () => {
    const promise = captureJdImage()
    const requestId = lastRequestId()

    listeners[0]({ type: 'jd-capture-result', requestId, cancelled: true })

    await expect(promise).resolves.toBeNull()
  })

  it('页面回传错误时抛出对应提示', async () => {
    const promise = captureJdImage()
    const requestId = lastRequestId()

    listeners[0]({ type: 'jd-capture-result', requestId, error: '当前页面不支持截图，请刷新页面后重试' })

    await expect(promise).rejects.toThrow('当前页面不支持截图，请刷新页面后重试')
  })

  it('消息发送失败时提示不支持截图', async () => {
    sendMessage.mockRejectedValue(new Error('Receiving end does not exist'))

    await expect(captureJdImage()).rejects.toThrow('当前页面不支持截图，请刷新页面后重试')
  })

  it('3 分钟未收到结果时超时', async () => {
    vi.useFakeTimers()
    const promise = captureJdImage()
    const assertion = expect(promise).rejects.toThrow('截图识别超时，请重试')

    await vi.advanceTimersByTimeAsync(3 * 60_000)
    await assertion
    expect(listeners).toHaveLength(0)
  })
})