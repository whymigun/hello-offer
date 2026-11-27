const CAPTURE_TIMEOUT_MS = 3 * 60_000

interface CaptureResultMessage {
  type?: string
  requestId?: string
  dataUrl?: string
  cancelled?: boolean
  error?: string
}

export function isCaptureSupported(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    !!chrome.runtime?.id &&
    typeof window !== 'undefined' &&
    window.self !== window.top
  )
}

export function captureJdImage(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const requestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cap-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('截图识别超时，请重试'))
    }, CAPTURE_TIMEOUT_MS)

    const cleanup = () => {
      clearTimeout(timer)
      chrome.runtime.onMessage.removeListener(listener)
    }

    const listener = (message: CaptureResultMessage) => {
      if (!message || message.type !== 'jd-capture-result' || message.requestId !== requestId) return
      cleanup()
      if (message.cancelled) return resolve(null)
      if (message.error) return reject(new Error(message.error))
      if (message.dataUrl) return resolve(message.dataUrl)
      reject(new Error('截图失败，请重试'))
    }

    chrome.runtime.onMessage.addListener(listener)
    try {
      chrome.runtime.sendMessage({ type: 'jd-capture-request', requestId }).catch(() => {
        cleanup()
        reject(new Error('当前页面不支持截图，请刷新页面后重试'))
      })
    } catch {
      cleanup()
      reject(new Error('当前页面不支持截图，请刷新页面后重试'))
    }
  })
}