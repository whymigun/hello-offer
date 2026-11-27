import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { storage } from '../services/storage'
import type { WidgetLayout, WidgetPosition } from '../services/storage'
import MockPage from './MockPage'

const LAUNCHER_W = 136
const LAUNCHER_H = 44
const WINDOW_W = 380
const WINDOW_MAX_H = 620
const EDGE = 8

const isEmbedded = typeof window !== 'undefined' && window.self !== window.top

function windowHeight() {
  return Math.min(WINDOW_MAX_H, window.innerHeight - 48)
}

function clamp(pos: WidgetPosition, width: number, height: number): WidgetPosition {
  const maxX = Math.max(EDGE, window.innerWidth - width - EDGE)
  const maxY = Math.max(EDGE, window.innerHeight - height - EDGE)
  return {
    x: Math.min(Math.max(EDGE, pos.x), maxX),
    y: Math.min(Math.max(EDGE, pos.y), maxY),
  }
}

function defaultLayout(): WidgetLayout {
  return {
    launcher: clamp(
      { x: window.innerWidth - LAUNCHER_W - 20, y: Math.round(window.innerHeight * 0.45) },
      LAUNCHER_W,
      LAUNCHER_H,
    ),
    window: clamp(
      { x: window.innerWidth - WINDOW_W - 24, y: Math.round((window.innerHeight - windowHeight()) / 2) },
      WINDOW_W,
      windowHeight(),
    ),
  }
}

interface DragSession {
  startX: number
  startY: number
  origin: WidgetPosition
  pos: WidgetPosition
  moved: boolean
}

function useDrag(
  getPos: () => WidgetPosition,
  setPos: (pos: WidgetPosition) => void,
  getSize: () => { width: number; height: number },
  onDragEnd?: (pos: WidgetPosition) => void,
) {
  const session = useRef<DragSession | null>(null)
  const dragged = useRef(false)

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    dragged.current = false
    const origin = getPos()
    session.current = { startX: event.clientX, startY: event.clientY, origin, pos: origin, moved: false }
    if (event.isTrusted) event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = session.current
    if (!current) return
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    if (!current.moved && Math.hypot(dx, dy) < 4) return
    current.moved = true
    dragged.current = true
    const { width, height } = getSize()
    current.pos = clamp({ x: current.origin.x + dx, y: current.origin.y + dy }, width, height)
    setPos(current.pos)
  }

  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const current = session.current
    if (!current) return
    session.current = null
    if (event.isTrusted) event.currentTarget.releasePointerCapture?.(event.pointerId)
    if (current.moved) onDragEnd?.(current.pos)
  }

  const consumeDragged = () => {
    const value = dragged.current
    dragged.current = false
    return value
  }

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, consumeDragged }
}

export default function WidgetShell({ children }: { children: ReactNode }) {
  if (isEmbedded) return <>{children}</>
  return <FloatingWidget>{children}</FloatingWidget>
}

function FloatingWidget({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [layout, setLayout] = useState<WidgetLayout>(defaultLayout)
  const layoutRef = useRef(layout)

  function applyLayout(next: WidgetLayout, persist: boolean) {
    layoutRef.current = next
    setLayout(next)
    if (persist) void storage.saveWidgetLayout(next)
  }

  useEffect(() => {
    let cancelled = false
    storage.getWidgetLayout().then((saved) => {
      if (cancelled || !saved) return
      applyLayout(
        {
          launcher: clamp(saved.launcher, LAUNCHER_W, LAUNCHER_H),
          window: clamp(saved.window, WINDOW_W, windowHeight()),
        },
        false,
      )
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    function handleResize() {
      const current = layoutRef.current
      applyLayout(
        {
          launcher: clamp(current.launcher, LAUNCHER_W, LAUNCHER_H),
          window: clamp(current.window, WINDOW_W, windowHeight()),
        },
        false,
      )
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const launcherDrag = useDrag(
    () => layoutRef.current.launcher,
    (pos) => applyLayout({ ...layoutRef.current, launcher: pos }, false),
    () => ({ width: LAUNCHER_W, height: LAUNCHER_H }),
    (pos) => applyLayout({ ...layoutRef.current, launcher: pos }, true),
  )

  const windowDrag = useDrag(
    () => layoutRef.current.window,
    (pos) => applyLayout({ ...layoutRef.current, window: pos }, false),
    () => ({ width: WINDOW_W, height: windowHeight() }),
    (pos) => applyLayout({ ...layoutRef.current, window: pos }, true),
  )

  return (
    <>
      <MockPage />
      {open ? (
        <section
          className="widget-window"
          style={{ left: layout.window.x, top: layout.window.y, width: WINDOW_W, height: windowHeight() }}
          aria-label="哈喽offer~"
        >
          <div
            className="widget-strip"
            title="拖动移动窗口"
            onPointerDown={windowDrag.onPointerDown}
            onPointerMove={windowDrag.onPointerMove}
            onPointerUp={windowDrag.onPointerUp}
            onPointerCancel={windowDrag.onPointerCancel}
          >
            <span className="strip-grip" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index} />
              ))}
            </span>
            <button
              type="button"
              className="strip-collapse"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setOpen(false)}
            >
              收起
            </button>
          </div>
          <div className="widget-body">{children}</div>
        </section>
      ) : (
        <button
          type="button"
          className="launcher"
          aria-label="求职打招呼"
          title="点击展开，可拖动"
          style={{ left: layout.launcher.x, top: layout.launcher.y }}
          onPointerDown={launcherDrag.onPointerDown}
          onPointerMove={launcherDrag.onPointerMove}
          onPointerUp={launcherDrag.onPointerUp}
          onPointerCancel={launcherDrag.onPointerCancel}
          onClick={() => {
            if (!launcherDrag.consumeDragged()) setOpen(true)
          }}
        >
          <span className="launcher-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
              <path d="M4.6 9.9 3.9 4.6 9 6.9Z" fill="#fff" />
              <path d="M19.4 9.9 20.1 4.6 15 6.9Z" fill="#fff" />
              <path d="M5.9 8.6 5.6 6.3 7.9 7.3Z" fill="#ffc2d4" />
              <path d="M18.1 8.6 18.4 6.3 16.1 7.3Z" fill="#ffc2d4" />
              <path
                d="M12 6.4C7.4 6.4 4 9.5 4 13.3c0 4 3.5 7.1 8 7.1s8-3.1 8-7.1c0-3.8-3.4-6.9-8-6.9Z"
                fill="#fff"
              />
              <path
                d="M8.4 13.1q1.5-1.9 3 0M12.6 13.1q1.5-1.9 3 0"
                stroke="#c2410c"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path d="M11 15.6q1 1.2 2 0" stroke="#c2410c" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </span>
          <span>求职打招呼</span>
        </button>
      )}
    </>
  )
}