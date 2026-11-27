import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Point } from '../types'

interface Props {
  points: Point[]
  onChange: (points: Point[]) => void
  onReextract: () => void
  onClose: () => void
}

type PointField = 'title' | 'content'

export default function PointsDialog({ points, onChange, onReextract, onClose }: Props) {
  const [editing, setEditing] = useState<{ id: string; field: PointField } | null>(null)
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newContent, setNewContent] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const selectedCount = points.filter((p) => p.selected).length

  function toggle(id: string) {
    onChange(points.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)))
  }

  function startEdit(point: Point, field: PointField) {
    setEditing({ id: point.id, field })
    setDraft(field === 'title' ? point.title : point.content)
  }

  function commitEdit() {
    if (!editing) return
    const value = draft.trim()
    if (editing.field === 'title' && !value) {
      setEditing(null)
      return
    }
    onChange(points.map((p) => (p.id === editing.id ? { ...p, [editing.field]: value } : p)))
    setEditing(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') commitEdit()
    if (event.key === 'Escape') setEditing(null)
  }

  function remove(id: string) {
    onChange(points.filter((p) => p.id !== id))
  }

  function closeAdd() {
    setAdding(false)
    setNewTitle('')
    setNewContent('')
    setAddError(null)
  }

  function submitAdd() {
    const title = newTitle.trim()
    if (!title) {
      setAddError('请填写标题')
      return
    }
    onChange([
      ...points,
      {
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        content: newContent.trim(),
        selected: true,
      },
    ])
    closeAdd()
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="核心竞争点">
      <div className="modal modal-wide">
        <div className="modal-head">
          <h2 className="modal-title">核心竞争点</h2>
          <button type="button" className="btn-icon" aria-label="关闭核心竞争点" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="section-hint">
          已选 {selectedCount}/{points.length} 条 · 至少勾选 1 条才能生成
        </p>
        <div className="points-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
            添加核心竞争点
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReextract}>
            简历提取处
          </button>
        </div>
        <ul className="point-list">
          {points.map((p) => (
            <li key={p.id} className={p.selected ? 'point-card' : 'point-card point-card-off'}>
              <input
                type="checkbox"
                checked={p.selected}
                aria-label={`选择竞争点：${p.title}`}
                onChange={() => toggle(p.id)}
              />
              <div className="point-body">
                {editing?.id === p.id && editing.field === 'title' ? (
                  <input
                    className="point-edit"
                    aria-label="竞争点标题"
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={handleKeyDown}
                  />
                ) : (
                  <button type="button" className="point-title" title="点击编辑标题" onClick={() => startEdit(p, 'title')}>
                    {p.title}
                  </button>
                )}
                {editing?.id === p.id && editing.field === 'content' ? (
                  <input
                    className="point-edit point-edit-content"
                    aria-label="竞争点内容"
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={handleKeyDown}
                  />
                ) : p.content ? (
                  <button type="button" className="point-content" title="点击编辑内容" onClick={() => startEdit(p, 'content')}>
                    {p.content}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="point-content point-content-empty"
                    onClick={() => startEdit(p, 'content')}
                  >
                    点击添加内容
                  </button>
                )}
              </div>
              <button type="button" className="btn-icon" aria-label={`删除竞争点：${p.title}`} onClick={() => remove(p.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      </div>

      {adding && (
        <div className="modal-overlay modal-overlay-nested" role="dialog" aria-modal="true" aria-label="添加核心竞争点">
          <div className="modal">
            <div className="modal-head">
              <h2 className="modal-title">添加核心竞争点</h2>
              <button type="button" className="btn-icon" aria-label="关闭添加核心竞争点" onClick={closeAdd}>
                ×
              </button>
            </div>
            <label>
              标题
              <input
                type="text"
                aria-label="新增竞争点标题"
                placeholder="例如：千万级项目重构"
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value)
                  setAddError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    submitAdd()
                  }
                }}
              />
            </label>
            <label>
              内容
              <input
                type="text"
                aria-label="新增竞争点内容"
                placeholder="例如：主导千万级用户重构，覆盖 12000 日活用户"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    submitAdd()
                  }
                }}
              />
            </label>
            {addError && (
              <p className="form-error" role="alert">
                {addError}
              </p>
            )}
            <div className="result-actions">
              <button type="button" className="btn btn-primary" onClick={submitAdd}>
                添加
              </button>
              <button type="button" className="btn btn-ghost" onClick={closeAdd}>
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}