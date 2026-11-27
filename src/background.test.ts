import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const source = readFileSync(resolve(process.cwd(), 'public/background.js'), 'utf8')

type ActionListener = (tab: { id?: number }) => unknown
type MessageListener = (
  message: unknown,
  sender: { tab?: { id?: number; windowId?: number } },
  sendResponse: (response: unknown) => void,
) => unknown

const clickListeners: ActionListener[] = []
const messageListeners: MessageListener[] = []
const sendMessage = vi.fn()
const runtimeSendMessage = vi.fn()
const executeScript = vi.fn()
const captureVisibleTab = vi.fn()

function mountBackground() {
  new Function(source)()
}

async function click(tab: { id?: number }) {
  await clickListeners[0](tab)
}

beforeEach(() => {
  clickListeners.length = 0
  messageListeners.length = 0
  sendMessage.mockReset()
  runtimeSendMessage.mockReset()
  executeScript.mockReset()
  captureVisibleTab.mockReset()
  sendMessage.mockResolvedValue(undefined)
  runtimeSendMessage.mockResolvedValue(undefined)
  executeScript.mockResolvedValue(undefined)
  vi.stubGlobal('chrome', {
    action: {
      onClicked: { addListener: (listener: ActionListener) => clickListeners.push(listener) },
    },
    tabs: { sendMessage, captureVisibleTab },
    scripting: { executeScript },
    runtime: {
      onMessage: { addListener: (listener: MessageListener) => messageListeners.push(listener) },
      sendMessage: runtimeSendMessage,
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('background 按需注入', () => {
  it('页面已有悬浮层时只发送切换消息，不重复注入', async () => {
    mountBackground()
    await click({ id: 7 })

    expect(sendMessage).toHaveBeenCalledWith(7, { type: 'toggle-widget' })
    expect(executeScript).not.toHaveBeenCalled()
  })

  it('页面尚未注入时注入 content.js，由注入脚本直接展开', async () => {
    sendMessage.mockRejectedValue(new Error('Receiving end does not exist'))
    mountBackground()
    await click({ id: 7 })

    expect(executeScript).toHaveBeenCalledWith({ target: { tabId: 7 }, files: ['content.js'] })
  })

  it('受限页面注入失败时安静退出', async () => {
    sendMessage.mockRejectedValue(new Error('Receiving end does not exist'))
    executeScript.mockRejectedValue(new Error('Cannot access a chrome:// URL'))
    mountBackground()

    await expect(click({ id: 7 })).resolves.toBeUndefined()
  })

  it('没有标签页 id 时不做任何事', async () => {
    mountBackground()
    await click({})

    expect(sendMessage).not.toHaveBeenCalled()
    expect(executeScript).not.toHaveBeenCalled()
  })
})

describe('background 截图消息', () => {
  it('iframe 的截图请求转发给同标签页的 content script', () => {
    mountBackground()
    messageListeners[0]({ type: 'jd-capture-request', requestId: 'r1' }, { tab: { id: 9 } }, vi.fn())

    expect(sendMessage).toHaveBeenCalledWith(9, { type: 'jd-capture-request', requestId: 'r1' })
  })

  it('content 请求截图时捕获当前可见标签页并回传 dataUrl', async () => {
    captureVisibleTab.mockResolvedValue('data:image/png;base64,FULL')
    mountBackground()
    const sendResponse = vi.fn()

    const keepAlive = messageListeners[0](
      { type: 'capture-visible-tab' },
      { tab: { id: 9, windowId: 3 } },
      sendResponse,
    )

    expect(keepAlive).toBe(true)
    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({ ok: true, dataUrl: 'data:image/png;base64,FULL' }),
    )
    expect(captureVisibleTab).toHaveBeenCalledWith(3, { format: 'png' })
  })

  it('截图失败时回传明确错误', async () => {
    captureVisibleTab.mockRejectedValue(new Error('Cannot capture'))
    mountBackground()
    const sendResponse = vi.fn()

    messageListeners[0]({ type: 'capture-visible-tab' }, { tab: { id: 9, windowId: 3 } }, sendResponse)

    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({ ok: false, error: '当前页面不支持截图，请刷新页面后重试' }),
    )
  })

  it('截图结果通过 runtime 消息广播回 iframe', () => {
    mountBackground()
    const result = { type: 'jd-capture-result', requestId: 'r1', dataUrl: 'data:image/png;base64,CROP' }

    messageListeners[0](result, {}, vi.fn())

    expect(runtimeSendMessage).toHaveBeenCalledWith(result)
  })
})