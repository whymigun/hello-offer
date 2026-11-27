import { useState } from 'react'
import type { FormEvent } from 'react'
import type { ApplicationRecord } from '../types'
import { storage } from '../services/storage'
import { countChars } from '../utils/countChars'
import { sanitizeText } from '../utils/sanitizeText'

interface Props {
  initialGreeting: string
  callLogIds: string[]
  skillId: string
  onClose: () => void
  onSaved: () => void
}

export default function RecordDialog({ initialGreeting, callLogIds, skillId, onClose, onSaved }: Props) {
  const [company, setCompany] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [greeting, setGreeting] = useState(initialGreeting)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    const name = sanitizeText(company)
    if (!name) {
      setError('请填写公司名称')
      return
    }
    if (!greeting.trim()) {
      setError('请填写打招呼语')
      return
    }
    setError(null)
    setSaving(true)
    const record: ApplicationRecord = {
      id: `record-${Date.now()}`,
      company: name,
      jobTitle: sanitizeText(jobTitle) || undefined,
      greeting: greeting.trim(),
      skillId,
      createdAt: Date.now(),
      callLogIds,
    }
    const existing = (await storage.getRecords()) ?? []
    await storage.saveRecords([...existing, record])
    onSaved()
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="记为投递">
      <div className="modal">
        <div className="modal-head">
          <h2 className="modal-title">记为投递</h2>
          <button type="button" className="btn-icon" aria-label="关闭记为投递" onClick={onClose}>
            ×
          </button>
        </div>
        <form className="settings-form" onSubmit={save}>
          <label>
            公司名称
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              onBlur={() => setCompany((value) => sanitizeText(value))}
              placeholder="例如：示例科技有限公司"
            />
          </label>
          <label>
            岗位（可选）
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              onBlur={() => setJobTitle((value) => sanitizeText(value))}
              placeholder="例如：前端工程师"
            />
          </label>
          <label>
            打招呼语
            <textarea rows={4} value={greeting} onChange={(e) => setGreeting(e.target.value)} />
          </label>
          <span className="section-hint">当前 {countChars(greeting)} 字</span>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? '保存中…' : '保存记录'}
          </button>
        </form>
      </div>
    </div>
  )
}