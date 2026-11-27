import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const source = readFileSync(resolve(process.cwd(), 'public/content.js'), 'utf8')

const onMessageListeners: Array<(message: unknown) => void> = []
const storageGet = vi.fn(async () => ({} as Record<string, unknown>))
const storageSet = vi.fn(async () => {})
const runtimeSendMessage = vi.fn(async (_message: unknown) => undefined as unknown)

class FakeImage {
  naturalWidth = 2048
  naturalHeight = 1536
  onload: (() => void) | null = null
  onerror: (() => void) | null = null

  set src(_value: string) {
    queueMicrotask(() => this.onload?.())
  }
}

const drawImage = vi.fn()

function stubCanvas() {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,CROPPED')
}

function mountContentScript() {
  new Function(source)()
}

function mountShadow(): ShadowRoot {
  const host = document.getElementById('job-greeter-root')
  if (!host || !host.shadowRoot) throw new Error('content script 未注入')
  return host.shadowRoot
}

function mountCaptureShadow(): ShadowRoot {
  const host = document.getElementById('job-greeter-capture-root')
  if (!host || !host.shadowRoot) throw new Error('截图覆盖层未创建')
  return host.shadowRoot
}

function firePointer(target: Element, type: string, x: number, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true })
  Object.assign(event, { clientX: x, clientY: y, button: 0 })
  target.dispatchEvent(event)
}

function dragSelection(surface: Element, from: { x: number; y: number }, to: { x: number; y: number }) {
  firePointer(surface, 'pointerdown', from.x, from.y)
  firePointer(surface, 'pointermove', to.x, to.y)
  firePointer(surface, 'pointerup', to.x, to.y)
}

beforeEach(() => {
  document.getElementById('job-greeter-root')?.remove()
  document.getElementById('job-greeter-capture-root')?.remove()
  onMessageListeners.length = 0
  storageGet.mockClear()
  storageSet.mockClear()
  runtimeSendMessage.mockClear()
  runtimeSendMessage.mockImplementation(async (message: unknown) => {
    const type = (message as { type?: string } | null)?.type
    if (type === 'capture-visible-tab') return { ok: true, dataUrl: 'data:image/png;base64,FULL' }
    return undefined
  })
  storageGet.mockImplementation(async () => ({}))
  drawImage.mockReset()
  stubCanvas()
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('chrome', {
    runtime: {
      getURL: (path: string) => `chrome-extension://test/${path}`,
      sendMessage: runtimeSendMessage,
      onMessage: { addListener: (listener: (message: unknown) => void) => onMessageListeners.push(listener) },
    },
    storage: { local: { get: storageGet, set: storageSet } },
  })
})

afterEach(() => {
  document.getElementById('job-greeter-root')?.remove()
  document.getElementById('job-greeter-capture-root')?.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function startCaptureFromToolbar(requestId = 'r1') {
  onMessageListeners[0]({ type: 'jd-capture-request', requestId })
  await vi.waitFor(() => mountCaptureShadow(), { timeout: 3000 })
  return mountCaptureShadow()
}

describe('content script 悬浮入口', () => {
  it('按需注入后直接展开小窗口并懒加载 iframe；收起回到图标，点击图标重新展开', () => {
    mountContentScript()
    const shadow = mountShadow()
    const launcher = shadow.querySelector<HTMLButtonElement>('.launcher')!
    const panel = shadow.querySelector<HTMLElement>('.panel')!
    const iframe = shadow.querySelector<HTMLIFrameElement>('iframe')!

    expect(launcher.textContent).toContain('求职打招呼')
    expect(launcher.querySelector('svg')).not.toBeNull()
    expect(launcher.style.display).toBe('none')
    expect(panel.style.display).toBe('flex')
    expect(panel.getAttribute('aria-label')).toBe('哈喽offer~')
    expect(iframe.getAttribute('title')).toBe('哈喽offer~')
    expect(iframe.getAttribute('src')).toBe('chrome-extension://test/index.html')

    shadow.querySelector<HTMLButtonElement>('.collapse')!.click()
    expect(panel.style.display).toBe('none')
    expect(launcher.style.display).toBe('inline-flex')

    launcher.click()
    expect(launcher.style.display).toBe('none')
    expect(panel.style.display).toBe('flex')
  })

  it('工具栏消息可切换窗口显隐', () => {
    mountContentScript()
    const shadow = mountShadow()
    const panel = shadow.querySelector<HTMLElement>('.panel')!

    const toggle = onMessageListeners[0]
    toggle({ type: 'toggle-widget' })
    expect(panel.style.display).toBe('none')
    toggle({ type: 'toggle-widget' })
    expect(panel.style.display).toBe('flex')
  })
})

describe('content script 截图框选', () => {
  it('隐藏悬浮窗后在选区确认时回传裁剪图，并恢复悬浮窗', async () => {
    mountContentScript()
    const host = document.getElementById('job-greeter-root')!

    const shadow = await startCaptureFromToolbar('r1')
    expect(host.style.display).toBe('none')
    expect(runtimeSendMessage).toHaveBeenCalledWith({ type: 'capture-visible-tab', requestId: 'r1' })

    const surface = shadow.querySelector<HTMLElement>('.surface')!
    dragSelection(surface, { x: 100, y: 120 }, { x: 300, y: 280 })

    const confirm = shadow.querySelector<HTMLButtonElement>('.confirm')!
    expect(confirm.disabled).toBe(false)
    confirm.click()

    expect(runtimeSendMessage).toHaveBeenCalledWith({
      type: 'jd-capture-result',
      requestId: 'r1',
      dataUrl: 'data:image/png;base64,CROPPED',
    })
    expect(drawImage).toHaveBeenCalledWith(
      expect.any(FakeImage),
      200,
      240,
      400,
      320,
      0,
      0,
      400,
      320,
    )
    expect(document.getElementById('job-greeter-capture-root')).toBeNull()
    expect(host.style.display).not.toBe('none')
  })

  it('Esc 取消时回传 cancelled 并恢复悬浮窗', async () => {
    mountContentScript()
    const host = document.getElementById('job-greeter-root')!
    await startCaptureFromToolbar('r2')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

    await vi.waitFor(() =>
      expect(runtimeSendMessage).toHaveBeenCalledWith({ type: 'jd-capture-result', requestId: 'r2', cancelled: true }),
    )
    expect(document.getElementById('job-greeter-capture-root')).toBeNull()
    expect(host.style.display).not.toBe('none')
  })

  it('截图失败时回传错误并恢复悬浮窗', async () => {
    runtimeSendMessage.mockImplementation(async (message: unknown) => {
      const type = (message as { type?: string } | null)?.type
      if (type === 'capture-visible-tab') return { ok: false, error: '当前页面不支持截图，请刷新页面后重试' }
      return undefined
    })
    mountContentScript()
    const host = document.getElementById('job-greeter-root')!

    onMessageListeners[0]({ type: 'jd-capture-request', requestId: 'r3' })

    await vi.waitFor(() =>
      expect(runtimeSendMessage).toHaveBeenCalledWith({
        type: 'jd-capture-result',
        requestId: 'r3',
        error: '当前页面不支持截图，请刷新页面后重试',
      }),
    )
    expect(document.getElementById('job-greeter-capture-root')).toBeNull()
    expect(host.style.display).not.toBe('none')
  })

  it('截图流程进行中重复请求被忽略', async () => {
    mountContentScript()
    await startCaptureFromToolbar('r4')
    onMessageListeners[0]({ type: 'jd-capture-request', requestId: 'r5' })

    const captureCalls = runtimeSendMessage.mock.calls.filter(
      ([message]) => (message as { type?: string }).type === 'capture-visible-tab',
    )
    expect(captureCalls).toHaveLength(1)
    expect(captureCalls[0][0]).toMatchObject({ requestId: 'r4' })
  })
})