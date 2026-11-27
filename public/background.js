chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'toggle-widget' })
    return
  } catch {
    // 页面尚未注入悬浮层，继续按需注入
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
  } catch {
    // chrome:// 等受限页面无法注入，忽略
  }
})

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message) return
  if (message.type === 'jd-capture-request') {
    const tabId = sender.tab && sender.tab.id
    if (tabId !== undefined) {
      chrome.tabs.sendMessage(tabId, { type: 'jd-capture-request', requestId: message.requestId }).catch(() => {})
    }
    return
  }
  if (message.type === 'capture-visible-tab') {
    const windowId = sender.tab && sender.tab.windowId
    chrome.tabs
      .captureVisibleTab(windowId, { format: 'png' })
      .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
      .catch((error) => {
        console.warn('[哈喽offer~] captureVisibleTab 失败：', error)
        sendResponse({ ok: false, error: '当前页面不支持截图，请刷新页面后重试' })
      })
    return true
  }
  if (message.type === 'jd-capture-result') {
    chrome.runtime.sendMessage(message).catch(() => {})
  }
})