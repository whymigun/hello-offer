import { useState } from 'react'
import type { FormEvent } from 'react'
import ResumeFileInput from './ResumeFileInput'
import type { ParsedResumeFile, ResumeSource } from '../types'

interface Props {
  initialText?: string
  submitLabel: string
  onExtract: (resumeText: string, source?: ResumeSource) => Promise<void>
}

export default function ResumeForm({ initialText = '', submitLabel, onExtract }: Props) {
  const [text, setText] = useState(initialText)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<ResumeSource | null>(null)
  const [pending, setPending] = useState<ParsedResumeFile | null>(null)

  function applyParsed(parsed: ParsedResumeFile) {
    setText(parsed.text)
    setSource({ kind: parsed.kind, fileName: parsed.fileName })
    setPending(null)
  }

  function handleParsed(parsed: ParsedResumeFile) {
    if (text.trim()) setPending(parsed)
    else applyParsed(parsed)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onExtract(text, source ?? { kind: 'paste' })
    } catch (err) {
      setError(err instanceof Error ? err.message : '提取失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <ResumeFileInput onParsed={handleParsed} disabled={busy} />
      {pending && (
        <div className="file-confirm" role="alert">
          <span>
            将用 {pending.fileName} 的解析结果（{pending.charCount} 字）覆盖已粘贴的内容
          </span>
          <div className="file-confirm-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => applyParsed(pending)}>
              替换
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPending(null)}>
              取消
            </button>
          </div>
        </div>
      )}
      <label className="field-label" htmlFor="resume-text">
        简历文本
      </label>
      <textarea
        id="resume-text"
        rows={8}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setSource(null)
        }}
        placeholder="上传文件自动填入，或把完整的简历内容粘贴到这里；仅在本机解析，不会展示给任何人"
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? '正在识别核心竞争点…' : submitLabel}
      </button>
    </form>
  )
}