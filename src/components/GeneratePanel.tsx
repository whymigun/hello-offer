import { useEffect, useRef, useState } from 'react'
import type { GenerateStage } from '../types'
import { clampMaxChars, countChars, HARD_MAX_GREETING_CHARS, MIN_MAX_GREETING_CHARS } from '../utils/countChars'

interface Props {
  jd: string
  onJdChange: (value: string) => void
  maxChars: number
  onMaxCharsChange: (value: number) => void
  stage: GenerateStage
  result: string | null
  error: string | null
  canGenerate: boolean
  onGenerate: () => void
  onOpenSkills: () => void
  onSaveRecord: (greeting: string) => void
  recordSaved: boolean
  canCapture: boolean
  onCaptureJd: () => Promise<string | null>
}

// 宿主页禁用 iframe 剪贴板（Permissions-Policy）时的兜底，与 content script 的方案保持同一条链
function fallbackCopy(text: string): boolean {
  if (typeof document.execCommand !== 'function') return false
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}

export default function GeneratePanel({
  jd,
  onJdChange,
  maxChars,
  onMaxCharsChange,
  stage,
  result,
  error,
  canGenerate,
  onGenerate,
  onOpenSkills,
  onSaveRecord,
  recordSaved,
  canCapture,
  onCaptureJd,
}: Props) {
  const [copied, setCopied] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [captureError, setCaptureError] = useState<string | null>(null)
  // 输入中的原文：允许临时清空以便重新输入，失焦后回到已保存的值
  const [maxCharsDraft, setMaxCharsDraft] = useState<string | null>(null)
  const copyTimer = useRef<number | undefined>(undefined)
  const resultRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => () => window.clearTimeout(copyTimer.current), [])

  useEffect(() => {
    if (stage === 'done' && result) {
      resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    }
  }, [stage, result])

  const busy = stage === 'generating' || stage === 'retrying'
  const resultCount = result ? countChars(result) : 0
  const overLimit = resultCount > maxChars

  async function copy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result)
      markCopied()
    } catch {
      if (fallbackCopy(result)) markCopied()
    }
  }

  async function capture() {
    if (capturing) return
    if (jd.trim() && !window.confirm('JD 输入框已有内容，截图识别结果将替换当前内容，是否继续？')) return
    setCaptureError(null)
    setCapturing(true)
    try {
      const text = await onCaptureJd()
      if (text !== null) onJdChange(text)
    } catch (error) {
      setCaptureError(error instanceof Error ? error.message : '截图识别失败，请重试')
    } finally {
      setCapturing(false)
    }
  }

  function markCopied() {
    setCopied(true)
    window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section className="generate">
      <h2 className="section-title">对标招聘信息</h2>
      <div className="jd-head">
        <label className="field-label" htmlFor="jd-text">
          招聘信息（JD）
        </label>
        <div className="jd-head-actions">
          {canCapture && (
            <button
              type="button"
              className="skill-trigger"
              title="截取页面中的 JD 区域并识别"
              disabled={capturing}
              onClick={() => void capture()}
            >
              {capturing ? '识别中…' : '截图识别'}
            </button>
          )}
          <button type="button" className="skill-trigger" title="查看生成打招呼语使用的技能" onClick={onOpenSkills}>
            生成Skill模板
          </button>
        </div>
      </div>
      <textarea
        id="jd-text"
        rows={4}
        value={jd}
        onChange={(e) => onJdChange(e.target.value)}
        placeholder={
          canCapture
            ? '把目标岗位的 JD 粘贴到这里，或点击「截图识别」框选页面区域…'
            : '把目标岗位的 JD 粘贴到这里，例如：负责 SaaS 数据中台前端开发，要求 3 年以上 React 经验…'
        }
      />
      {capturing && (
        <p className="status-line">
          <span className="spinner" />
          正在识别截图中的招聘信息…
        </p>
      )}
      {captureError && (
        <div className="error-banner" role="alert">
          <span>{captureError}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void capture()}>
            重试
          </button>
        </div>
      )}
      <div className="max-chars-row">
        <label className="field-label" htmlFor="max-chars">
          打招呼语字数上限
        </label>
        <input
          id="max-chars"
          className="max-chars-input"
          type="number"
          min={MIN_MAX_GREETING_CHARS}
          max={HARD_MAX_GREETING_CHARS}
          step={1}
          value={maxCharsDraft ?? String(maxChars)}
          onChange={(event) => {
            const text = event.target.value
            if (text === '') {
              setMaxCharsDraft('')
              return
            }
            const value = Number(text)
            if (!Number.isFinite(value)) return
            const next = clampMaxChars(value)
            onMaxCharsChange(next)
            setMaxCharsDraft(next === value ? text : String(next))
          }}
          onBlur={() => setMaxCharsDraft(null)}
        />
        <span className="max-chars-hint">最多 {HARD_MAX_GREETING_CHARS} 字</span>
      </div>
      <button type="button" className="btn btn-primary btn-block" disabled={!canGenerate} onClick={onGenerate}>
        {busy ? '生成中…' : '生成打招呼语'}
      </button>
      {!canGenerate && !busy && (
        <p className="section-hint">至少勾选 1 个竞争点，并粘贴 JD 后才能生成</p>
      )}

      {stage === 'generating' && (
        <p className="status-line">
          <span className="spinner" />
          正在生成打招呼语…
        </p>
      )}
      {stage === 'retrying' && (
        <p className="status-line">
          <span className="spinner" />
          超出字数，正在自动重试…
        </p>
      )}
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGenerate}>
            重试
          </button>
        </div>
      )}
      {result && stage === 'done' && (
        <div className="result-card" ref={resultRef}>
          <div className="result-head">
            <span className="result-label">生成的打招呼语</span>
            <span className={overLimit ? 'badge badge-danger' : 'badge'}>
              {resultCount}/{maxChars}
            </span>
          </div>
          <p className="result-text">{result}</p>
          {overLimit && <p className="over-hint">超出 {maxChars} 字，可手动修改或换一个</p>}
          <div className="result-actions">
            <button type="button" className="btn btn-primary" onClick={copy}>
              {copied ? '已复制' : '复制'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={onGenerate}>
              换一个
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={recordSaved}
              onClick={() => result && onSaveRecord(result)}
            >
              {recordSaved ? '已记录' : '记为投递'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}