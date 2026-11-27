(() => {
  'use strict'

  if (window.top !== window.self) return
  if (document.getElementById('job-greeter-root')) return

  const LAUNCHER_WIDTH = 136
  const LAUNCHER_HEIGHT = 44
  const WINDOW_WIDTH = 380
  const EDGE = 8
  const STORAGE_KEY = 'widgetLayout'

  const windowHeight = () => Math.min(620, window.innerHeight - 48)

  const clamp = (pos, width, height) => {
    const maxX = Math.max(EDGE, window.innerWidth - width - EDGE)
    const maxY = Math.max(EDGE, window.innerHeight - height - EDGE)
    return {
      x: Math.min(Math.max(EDGE, pos.x), maxX),
      y: Math.min(Math.max(EDGE, pos.y), maxY),
    }
  }

  const layout = {
    launcher: clamp(
      { x: window.innerWidth - LAUNCHER_WIDTH - 20, y: Math.round(window.innerHeight * 0.45) },
      LAUNCHER_WIDTH,
      LAUNCHER_HEIGHT,
    ),
    window: clamp(
      { x: window.innerWidth - WINDOW_WIDTH - 24, y: Math.round((window.innerHeight - windowHeight()) / 2) },
      WINDOW_WIDTH,
      windowHeight(),
    ),
  }

  const host = document.createElement('job-greeter-root')
  host.id = 'job-greeter-root'
  const shadow = host.attachShadow({ mode: 'open' })
  document.documentElement.appendChild(host)

  const style = document.createElement('style')
  style.textContent = `
    .launcher { position: fixed; z-index: 2147483000; display: inline-flex; align-items: center; gap: 7px; padding: 10px 14px; font-family: system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 13px; font-weight: 600; color: #fff; background: linear-gradient(135deg, #ff9b3d, #f2700c); border: none; border-radius: 999px; box-shadow: 0 6px 20px rgba(242, 112, 12, 0.35); cursor: grab; touch-action: none; user-select: none; }
    .launcher:active { cursor: grabbing; }
    .launcher svg { display: block; }
    .panel { position: fixed; z-index: 2147483000; display: none; flex-direction: column; width: ${WINDOW_WIDTH}px; background: #fffdfb; border-radius: 18px; box-shadow: 0 24px 64px rgba(74, 45, 18, 0.26); overflow: hidden; }
    .strip { display: flex; flex: none; align-items: center; justify-content: space-between; height: 30px; padding: 0 10px 0 12px; background: #fbf6f0; border-bottom: 1px solid #efe3d6; cursor: grab; touch-action: none; user-select: none; }
    .strip:active { cursor: grabbing; }
    .grip { display: grid; grid-template-columns: repeat(2, 3px); gap: 3px; }
    .grip i { width: 3px; height: 3px; border-radius: 50%; background: #c7b3a0; }
    .collapse { padding: 3px 8px; font-family: system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 12px; color: #6f6156; background: none; border: none; border-radius: 8px; cursor: pointer; }
    .collapse:hover { background: #f3e9dd; }
    .panel iframe { flex: 1; width: 100%; border: none; }
  `
  shadow.appendChild(style)

  const launcher = document.createElement('button')
  launcher.type = 'button'
  launcher.className = 'launcher'
  launcher.setAttribute('aria-label', '求职打招呼')
  launcher.title = '点击展开，可拖动'
  launcher.style.display = 'inline-flex'
  launcher.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.6 9.9 3.9 4.6 9 6.9Z" fill="#fff"/><path d="M19.4 9.9 20.1 4.6 15 6.9Z" fill="#fff"/><path d="M5.9 8.6 5.6 6.3 7.9 7.3Z" fill="#ffc2d4"/><path d="M18.1 8.6 18.4 6.3 16.1 7.3Z" fill="#ffc2d4"/><path d="M12 6.4C7.4 6.4 4 9.5 4 13.3c0 4 3.5 7.1 8 7.1s8-3.1 8-7.1c0-3.8-3.4-6.9-8-6.9Z" fill="#fff"/><path d="M8.4 13.1q1.5-1.9 3 0M12.6 13.1q1.5-1.9 3 0" stroke="#c2410c" stroke-width="1.6" stroke-linecap="round"/><path d="M11 15.6q1 1.2 2 0" stroke="#c2410c" stroke-width="1.3" stroke-linecap="round"/></svg><span>求职打招呼</span>'

  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.style.display = 'none'
  panel.setAttribute('aria-label', '哈喽offer~')
  panel.innerHTML = `
    <div class="strip">
      <span class="grip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
      <button type="button" class="collapse">收起</button>
    </div>
    <iframe title="哈喽offer~"></iframe>
  `

  shadow.appendChild(launcher)
  shadow.appendChild(panel)

  const iframe = panel.querySelector('iframe')
  const strip = panel.querySelector('.strip')
  const collapseButton = panel.querySelector('.collapse')

  const placeLauncher = () => {
    launcher.style.left = layout.launcher.x + 'px'
    launcher.style.top = layout.launcher.y + 'px'
  }

  const placePanel = () => {
    panel.style.left = layout.window.x + 'px'
    panel.style.top = layout.window.y + 'px'
    panel.style.height = windowHeight() + 'px'
  }

  placeLauncher()
  placePanel()

  let opened = false

  const setOpen = (next) => {
    opened = next
    if (next) {
      if (!iframe.getAttribute('src')) iframe.src = chrome.runtime.getURL('index.html')
      placePanel()
      panel.style.display = 'flex'
      launcher.style.display = 'none'
    } else {
      panel.style.display = 'none'
      placeLauncher()
      launcher.style.display = 'inline-flex'
    }
  }

  const saveLayout = () => {
    chrome.storage.local.set({ [STORAGE_KEY]: layout }).catch(() => {})
  }

  const makeDraggable = (element, getPos, setPos, getSize) => {
    let session = null
    let dragged = false

    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      dragged = false
      const origin = getPos()
      session = { startX: event.clientX, startY: event.clientY, origin, pos: origin, moved: false }
      if (event.isTrusted) {
        try {
          element.setPointerCapture(event.pointerId)
        } catch {
          /* 合成事件没有有效 pointerId 时忽略捕获 */
        }
      }
    })

    element.addEventListener('pointermove', (event) => {
      if (!session) return
      const dx = event.clientX - session.startX
      const dy = event.clientY - session.startY
      if (!session.moved && Math.hypot(dx, dy) < 4) return
      session.moved = true
      dragged = true
      const size = getSize()
      session.pos = clamp({ x: session.origin.x + dx, y: session.origin.y + dy }, size.width, size.height)
      setPos(session.pos)
    })

    const end = (event) => {
      if (!session) return
      session = null
      if (event.isTrusted) {
        try {
          element.releasePointerCapture(event.pointerId)
        } catch {
          /* 同上 */
        }
      }
      if (dragged) saveLayout()
    }

    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)

    return {
      consumeDragged() {
        const value = dragged
        dragged = false
        return value
      },
    }
  }

  const launcherDrag = makeDraggable(
    launcher,
    () => layout.launcher,
    (pos) => {
      layout.launcher = pos
      placeLauncher()
    },
    () => ({ width: LAUNCHER_WIDTH, height: LAUNCHER_HEIGHT }),
  )

  launcher.addEventListener('click', () => {
    if (launcherDrag.consumeDragged()) return
    setOpen(true)
  })

  makeDraggable(
    strip,
    () => layout.window,
    (pos) => {
      layout.window = pos
      placePanel()
    },
    () => ({ width: WINDOW_WIDTH, height: windowHeight() }),
  )

  collapseButton.addEventListener('pointerdown', (event) => event.stopPropagation())
  collapseButton.addEventListener('click', () => setOpen(false))

  setOpen(true)

  chrome.storage.local
    .get(STORAGE_KEY)
    .then((result) => {
      const saved = result && result[STORAGE_KEY]
      if (!saved) return
      layout.launcher = clamp(saved.launcher, LAUNCHER_WIDTH, LAUNCHER_HEIGHT)
      layout.window = clamp(saved.window, WINDOW_WIDTH, windowHeight())
      placeLauncher()
      placePanel()
    })
    .catch(() => {})

  window.addEventListener('resize', () => {
    layout.launcher = clamp(layout.launcher, LAUNCHER_WIDTH, LAUNCHER_HEIGHT)
    layout.window = clamp(layout.window, WINDOW_WIDTH, windowHeight())
    placeLauncher()
    placePanel()
  })

  chrome.runtime.onMessage.addListener((message) => {
    if (!message) return
    if (message.type === 'toggle-widget') {
      setOpen(!opened)
      return
    }
    if (message.type === 'jd-capture-request' && typeof message.requestId === 'string') {
      startCapture(message.requestId)
    }
  })

  const CAPTURE_ROOT_ID = 'job-greeter-capture-root'
  const CAPTURE_MAX_EDGE = 1600
  const CAPTURE_MIN_SELECTION = 24
  let captureActive = false

  const nextFrame = () =>
    new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    })

  const sendCaptureResult = (requestId, payload) => {
    try {
      const pending = chrome.runtime.sendMessage({ type: 'jd-capture-result', requestId, ...payload })
      if (pending && typeof pending.catch === 'function') pending.catch(() => {})
    } catch {
      /* 扩展上下文失效时忽略 */
    }
  }

  const startCapture = (requestId) => {
    if (captureActive) return
    captureActive = true
    const previousDisplay = host.style.display
    host.style.display = 'none'

    const restoreHost = () => {
      host.style.display = previousDisplay
      captureActive = false
    }

    let request
    nextFrame()
      .then(() => {
        request = chrome.runtime.sendMessage({ type: 'capture-visible-tab', requestId })
        return request
      })
      .then((response) => {
        if (!response || !response.ok || !response.dataUrl) {
          const error = (response && response.error) || '当前页面不支持截图，请刷新页面后重试'
          restoreHost()
          sendCaptureResult(requestId, { error })
          return
        }
        openOverlay(requestId, response.dataUrl, restoreHost)
      })
      .catch(() => {
        restoreHost()
        sendCaptureResult(requestId, { error: '当前页面不支持截图，请刷新页面后重试' })
      })
  }

  const openOverlay = (requestId, dataUrl, restoreHost) => {
    const image = new Image()
    image.onload = () => buildOverlay(requestId, image, dataUrl, restoreHost)
    image.onerror = () => {
      restoreHost()
      sendCaptureResult(requestId, { error: '截图处理失败，请重试' })
    }
    image.src = dataUrl
  }

  const buildOverlay = (requestId, image, dataUrl, restoreHost) => {
    const captureHost = document.createElement('div')
    captureHost.id = CAPTURE_ROOT_ID
    const root = captureHost.attachShadow({ mode: 'open' })

    const style = document.createElement('style')
    style.textContent = `
      .capture { position: fixed; inset: 0; z-index: 2147483646; font-family: system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; }
      .shot { position: fixed; inset: 0; width: 100%; height: 100%; }
      .surface { position: fixed; inset: 0; cursor: crosshair; touch-action: none; }
      .shade { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); pointer-events: none; }
      .selection { position: fixed; display: none; border: 2px solid #f2700c; background: rgba(242, 112, 12, 0.1); box-shadow: 0 0 0 100vmax rgba(15, 23, 42, 0.45); pointer-events: none; }
      .hint { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); padding: 8px 16px; font-size: 13px; color: #fff; background: rgba(17, 24, 39, 0.82); border-radius: 999px; white-space: nowrap; pointer-events: none; }
      .actions { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; padding: 10px; background: rgba(17, 24, 39, 0.82); border-radius: 12px; }
      .actions button { padding: 8px 18px; font-size: 13px; font-weight: 600; border: none; border-radius: 8px; cursor: pointer; }
      .actions .cancel { color: #e5e7eb; background: rgba(255, 255, 255, 0.14); }
      .actions .confirm { color: #fff; background: #e8590c; }
      .actions .confirm:disabled { opacity: 0.45; cursor: not-allowed; }
    `
    root.appendChild(style)

    const wrap = document.createElement('div')
    wrap.className = 'capture'
    const shot = document.createElement('img')
    shot.className = 'shot'
    shot.src = dataUrl
    const surface = document.createElement('div')
    surface.className = 'surface'
    const shade = document.createElement('div')
    shade.className = 'shade'
    const selection = document.createElement('div')
    selection.className = 'selection'
    surface.appendChild(shade)
    surface.appendChild(selection)

    const hint = document.createElement('div')
    hint.className = 'hint'
    hint.textContent = '拖动框选招聘信息区域，Esc 取消'

    const actions = document.createElement('div')
    actions.className = 'actions'
    const cancelButton = document.createElement('button')
    cancelButton.type = 'button'
    cancelButton.className = 'cancel'
    cancelButton.textContent = '取消'
    const confirmButton = document.createElement('button')
    confirmButton.type = 'button'
    confirmButton.className = 'confirm'
    confirmButton.textContent = '识别此区域'
    confirmButton.disabled = true
    actions.appendChild(cancelButton)
    actions.appendChild(confirmButton)

    wrap.appendChild(shot)
    wrap.appendChild(surface)
    wrap.appendChild(hint)
    wrap.appendChild(actions)
    root.appendChild(wrap)
    document.documentElement.appendChild(captureHost)

    let session = null
    let rect = null

    const preventScroll = (event) => event.preventDefault()
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      finish({ cancelled: true })
    }

    const teardown = () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('wheel', preventScroll)
      window.removeEventListener('touchmove', preventScroll)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      captureHost.remove()
      restoreHost()
    }

    const finish = (payload) => {
      teardown()
      sendCaptureResult(requestId, payload)
    }

    const drawSelection = () => {
      if (!rect) return
      shade.style.display = 'none'
      selection.style.display = 'block'
      selection.style.left = `${rect.x}px`
      selection.style.top = `${rect.y}px`
      selection.style.width = `${rect.width}px`
      selection.style.height = `${rect.height}px`
      confirmButton.disabled = rect.width < CAPTURE_MIN_SELECTION || rect.height < CAPTURE_MIN_SELECTION
    }

    const onDown = (event) => {
      if (event.button !== 0) return
      session = { startX: event.clientX, startY: event.clientY }
      rect = { x: event.clientX, y: event.clientY, width: 0, height: 0 }
      drawSelection()
    }

    const onMove = (event) => {
      if (!session) return
      const x = Math.max(0, Math.min(session.startX, event.clientX))
      const y = Math.max(0, Math.min(session.startY, event.clientY))
      const right = Math.min(window.innerWidth, Math.max(session.startX, event.clientX))
      const bottom = Math.min(window.innerHeight, Math.max(session.startY, event.clientY))
      rect = { x, y, width: right - x, height: bottom - y }
      drawSelection()
    }

    const onUp = () => {
      session = null
    }

    const crop = () => {
      if (!rect) return
      const naturalWidth = image.naturalWidth || window.innerWidth
      const naturalHeight = image.naturalHeight || window.innerHeight
      const scaleX = naturalWidth / window.innerWidth
      const scaleY = naturalHeight / window.innerHeight
      const sourceX = Math.round(rect.x * scaleX)
      const sourceY = Math.round(rect.y * scaleY)
      const sourceWidth = Math.max(1, Math.round(rect.width * scaleX))
      const sourceHeight = Math.max(1, Math.round(rect.height * scaleY))
      const longEdge = Math.max(sourceWidth, sourceHeight)
      const ratio = longEdge > CAPTURE_MAX_EDGE ? CAPTURE_MAX_EDGE / longEdge : 1

      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(sourceWidth * ratio))
      canvas.height = Math.max(1, Math.round(sourceHeight * ratio))
      const context = canvas.getContext('2d')
      if (!context) {
        finish({ error: '截图处理失败，请重试' })
        return
      }
      context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
      finish({ dataUrl: canvas.toDataURL('image/png') })
    }

    surface.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('wheel', preventScroll, { passive: false })
    window.addEventListener('touchmove', preventScroll, { passive: false })
    cancelButton.addEventListener('click', () => finish({ cancelled: true }))
    confirmButton.addEventListener('click', crop)
  }
})()