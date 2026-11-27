import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { parseResumeFile } from '../services/fileParse'
import type { ParsedResumeFile } from '../types'

interface Props {
  onParsed: (parsed: ParsedResumeFile) => void
  disabled?: boolean
}

export default function ResumeFileInput({ onParsed, disabled = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [parsed, setParsed] = useState<ParsedResumeFile | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file || busy || disabled) return
    setBusy(true)
    setError(null)
    try {
      const result = await parseResumeFile(file)
      setParsed(result)
      onParsed(result)
    } catch (err) {
      setParsed(null)
      setError(err instanceof Error ? err.message : '文件解析失败，请重试')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (!busy && !disabled) setDragging(true)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    void handleFile(event.dataTransfer.files[0])
  }

  const blocked = busy || disabled

  return (
    <div
      className={`file-drop${dragging ? ' dragging' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={blocked}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? '正在解析文件…' : '上传 PDF / Word 简历'}
      </button>
      <span className="file-drop-hint">{busy ? '解析中，请稍候' : '或把 .pdf / .docx 拖到这里'}</span>
      <input
        ref={inputRef}
        type="file"
        className="file-input-hidden"
        accept=".pdf,.docx"
        aria-label="选择简历文件"
        disabled={blocked}
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      {parsed && !busy && (
        <p className="file-status">
          已解析 {parsed.fileName}
          {parsed.pages ? `（${parsed.pages} 页 · ${parsed.charCount} 字）` : `（${parsed.charCount} 字）`}
          ，请校对下方文本
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}