import { useEffect, useState } from 'react'
import type { ApplicationRecord, CallKind, CallLog, CompanyProfile, ResolvedModelConfig } from '../types'
import { getCompanyProfile } from '../services/companyInfo'
import { storage } from '../services/storage'
import { sanitizeText } from '../utils/sanitizeText'

const KIND_LABEL: Record<CallKind, string> = {
  extract: '简历提取',
  generate: '生成招呼语',
  retry: '超字重试',
  search: '联网搜索',
  companyInfo: '公司总结',
  vision: '识图提取',
}

interface Props {
  searchModelConfig: ResolvedModelConfig
  onClose: () => void
}

export default function RecordsDialog({ searchModelConfig, onClose }: Props) {
  const [records, setRecords] = useState<ApplicationRecord[]>([])
  const [callLogs, setCallLogs] = useState<CallLog[]>([])
  const [profiles, setProfiles] = useState<CompanyProfile[]>([])
  const [loaded, setLoaded] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [openCompany, setOpenCompany] = useState<string | null>(null)
  const [infoLoading, setInfoLoading] = useState(false)
  const [infoError, setInfoError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [companyDraft, setCompanyDraft] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([storage.getRecords(), storage.getCallLogs(), storage.getCompanyProfiles()]).then(
      ([savedRecords, savedLogs, savedProfiles]) => {
        if (cancelled) return
        setRecords(savedRecords ?? [])
        setCallLogs(savedLogs ?? [])
        setProfiles(savedProfiles ?? [])
        setLoaded(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const sortedRecords = [...records].sort((a, b) => b.createdAt - a.createdAt)
  const totalCalls = callLogs.length
  const llmLogs = callLogs.filter((log) => log.kind !== 'search')
  const tokenLogs = llmLogs.filter((log) => log.promptTokens !== undefined || log.completionTokens !== undefined)
  const totalTokens = tokenLogs.reduce((sum, log) => sum + (log.promptTokens ?? 0) + (log.completionTokens ?? 0), 0)
  const missingUsage = tokenLogs.length < llmLogs.length
  const avgDurationMs =
    totalCalls === 0 ? 0 : Math.round(callLogs.reduce((sum, log) => sum + log.durationMs, 0) / totalCalls)

  function linkedLogs(record: ApplicationRecord): CallLog[] {
    return record.callLogIds
      .map((id) => callLogs.find((log) => log.id === id))
      .filter((log): log is CallLog => Boolean(log))
  }

  function profileFor(company: string): CompanyProfile | null {
    return profiles.find((profile) => profile.name === sanitizeText(company)) ?? null
  }

  async function queryCompany(company: string, forceRefresh = false) {
    setInfoLoading(true)
    setInfoError(null)
    try {
      const profile = await getCompanyProfile({ company, config: searchModelConfig, forceRefresh })
      setProfiles((prev) => [...prev.filter((item) => item.name !== profile.name), profile])
    } catch (error) {
      setInfoError(error instanceof Error ? error.message : '查询失败，请重试')
    } finally {
      setInfoLoading(false)
    }
  }

  function toggleCompany(company: string) {
    if (openCompany === company) {
      setOpenCompany(null)
      setInfoError(null)
      return
    }
    setOpenCompany(company)
    setInfoError(null)
    if (!profileFor(company)) void queryCompany(company)
  }

  async function removeRecord(id: string) {
    if (!window.confirm('确定删除这条投递记录？')) return
    const next = records.filter((record) => record.id !== id)
    await storage.saveRecords(next)
    setRecords(next)
  }

  function startRename(record: ApplicationRecord) {
    setEditingId(record.id)
    setCompanyDraft(record.company)
  }

  function cancelRename() {
    setEditingId(null)
    setCompanyDraft('')
  }

  async function saveCompany(record: ApplicationRecord) {
    const company = companyDraft.trim()
    if (!company) return
    if (company === record.company) {
      cancelRename()
      return
    }
    const next = records.map((item) => (item.id === record.id ? { ...item, company } : item))
    await storage.saveRecords(next)
    setRecords(next)
    if (openCompany === record.company) setOpenCompany(null)
    setInfoError(null)
    cancelRename()
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="投递记录">
      <div className="modal modal-wide">
        <div className="modal-head">
          <h2 className="modal-title">投递记录</h2>
          <button type="button" className="btn-icon" aria-label="关闭投递记录" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="records-stats">
          调用 {totalCalls} 次 · {totalTokens} tokens · 平均 {(avgDurationMs / 1000).toFixed(1)}s
          {missingUsage && <span className="records-note">（部分调用未返回 usage）</span>}
        </p>
        {loaded && sortedRecords.length === 0 && (
          <p className="section-hint">还没有投递记录。生成招呼语后点「记为投递」即可保存。</p>
        )}
        <ul className="record-list">
          {sortedRecords.map((record) => {
            const expanded = expandedId === record.id
            const profile = profileFor(record.company)
            const infoOpen = openCompany === record.company
            return (
              <li key={record.id} className="record-card">
                {editingId === record.id ? (
                  <form
                    className="company-edit"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void saveCompany(record)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        cancelRename()
                      }
                    }}
                  >
                    <input
                      aria-label="公司名称"
                      value={companyDraft}
                      maxLength={60}
                      autoFocus
                      onChange={(event) => setCompanyDraft(event.target.value)}
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!companyDraft.trim()}>
                      保存
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cancelRename}>
                      取消
                    </button>
                  </form>
                ) : (
                  <div className="record-head">
                    <button
                      type="button"
                      className="record-toggle"
                      onClick={() => setExpandedId(expanded ? null : record.id)}
                    >
                      <span className="record-company">{record.company}</span>
                      <span className="record-meta">
                        {record.jobTitle && <span>{record.jobTitle} · </span>}
                        {new Date(record.createdAt).toLocaleDateString('zh-CN')}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn-icon record-edit"
                      aria-label={`修改公司名称：${record.company}`}
                      title="修改公司名称"
                      onClick={() => startRename(record)}
                    >
                      ✎
                    </button>
                  </div>
                )}
                {!expanded && <p className="record-preview">{record.greeting}</p>}
                {expanded && (
                  <div className="record-detail">
                    <p className="record-full">{record.greeting}</p>
                    {linkedLogs(record).length > 0 && (
                      <ul className="log-list">
                        {linkedLogs(record).map((log) => (
                          <li key={log.id} className="log-row">
                            {KIND_LABEL[log.kind]} · {log.ok ? '成功' : '失败'} ·{' '}
                            {log.promptTokens !== undefined || log.completionTokens !== undefined
                              ? `${(log.promptTokens ?? 0) + (log.completionTokens ?? 0)} tokens`
                              : '—'}{' '}
                            · {(log.durationMs / 1000).toFixed(1)}s
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                <div className="record-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleCompany(record.company)}>
                    {infoOpen ? '收起公司信息' : profile ? '公司信息' : '查询公司信息'}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => void removeRecord(record.id)}>
                    删除
                  </button>
                </div>
                {infoOpen && (
                  <div className="info-panel">
                    {infoLoading && (
                      <p className="status-line">
                        <span className="spinner" />
                        正在查询公开信息…
                      </p>
                    )}
                    {infoError && (
                      <div className="error-banner" role="alert">
                        <span>{infoError}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void queryCompany(record.company, true)}
                        >
                          重试
                        </button>
                      </div>
                    )}
                    {profile && !infoLoading && (
                      <>
                        <div className="result-head">
                          <span className="result-label">主营业务</span>
                        </div>
                        <p className="result-text">{profile.summary}</p>
                        {profile.sources.length > 0 && (
                          <ul className="source-list">
                            {profile.sources.map((source) => (
                              <li key={source.url}>
                                <a href={source.url} target="_blank" rel="noreferrer">
                                  {source.title || source.url}
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="info-foot">
                          <span className="section-hint">
                            更新于 {new Date(profile.updatedAt).toLocaleString('zh-CN')}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={infoLoading}
                            onClick={() => void queryCompany(record.company, true)}
                          >
                            重新查询
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}