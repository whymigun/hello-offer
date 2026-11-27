import { useEffect, useRef, useState } from 'react'
import GeneratePanel from './components/GeneratePanel'
import PointsDialog from './components/PointsDialog'
import RecordDialog from './components/RecordDialog'
import RecordsDialog from './components/RecordsDialog'
import ResumeForm from './components/ResumeForm'
import SettingsDialog from './components/SettingsDialog'
import SetupScreen from './components/SetupScreen'
import SkillDialog from './components/SkillDialog'
import WidgetShell from './components/WidgetShell'
import { extractPoints, generateGreeting } from './services/ai'
import type { PointDraft } from './services/ai'
import { captureJdImage, isCaptureSupported } from './services/jdCapture'
import { storage } from './services/storage'
import { extractJdFromImage } from './services/vision'
import { DEFAULT_SKILL, SKILLS } from './skills'
import { resolveModelConfig } from './utils/capability'
import { clampMaxChars, DEFAULT_MAX_GREETING_CHARS } from './utils/countChars'
import type {
  CapabilityConfig,
  Config,
  GenerateStage,
  Point,
  Profile,
  ResumeSource,
  ResolvedModelConfig,
  Skill,
} from './types'

function buildPoints(drafts: PointDraft[]): Point[] {
  return drafts.map((draft, index) => ({
    id: `p-${Date.now()}-${index}`,
    title: draft.title,
    content: draft.content,
    selected: true,
  }))
}

export default function App() {
  const [booted, setBooted] = useState(false)
  const [config, setConfig] = useState<Config | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null)
  const [visionConfig, setVisionConfig] = useState<CapabilityConfig | null>(null)
  const [searchModelConfig, setSearchModelConfig] = useState<CapabilityConfig | null>(null)
  const [maxChars, setMaxChars] = useState(DEFAULT_MAX_GREETING_CHARS)

  useEffect(() => {
    let cancelled = false
    void storage.removeLegacySearchConfig()
    Promise.all([
      storage.getConfig(),
      storage.getProfile(),
      storage.getSelectedSkillId(),
      storage.getVisionConfig(),
      storage.getSearchModelConfig(),
      storage.getGreetingPrefs(),
    ]).then(([savedConfig, savedProfile, savedSkillId, savedVision, savedSearchModel, savedPrefs]) => {
      if (cancelled) return
      setConfig(savedConfig)
      setProfile(savedProfile)
      setSelectedSkillId(savedSkillId)
      setVisionConfig(savedVision)
      setSearchModelConfig(savedSearchModel)
      setMaxChars(clampMaxChars(savedPrefs?.maxChars))
      setBooted(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!booted) {
    return (
      <WidgetShell>
        <div className="app-panel">
          <div className="boot">加载中…</div>
        </div>
      </WidgetShell>
    )
  }

  if (!config) {
    return (
      <WidgetShell>
        <div className="app-panel">
          <SetupScreen
            onSubmit={(next, vision, search) => {
              setConfig(next)
              setVisionConfig(vision)
              setSearchModelConfig(search)
              void storage.saveConfig(next)
              void (vision ? storage.saveVisionConfig(vision) : storage.removeVisionConfig())
              void (search ? storage.saveSearchModelConfig(search) : storage.removeSearchModelConfig())
            }}
          />
        </div>
      </WidgetShell>
    )
  }

  const skill = SKILLS.find((item) => item.id === selectedSkillId) ?? DEFAULT_SKILL

  return (
    <WidgetShell>
      <div className="app-panel">
        <MainScreen
          config={config}
          profile={profile}
          skill={skill}
          maxChars={maxChars}
          onMaxCharsChange={(value) => {
            setMaxChars(value)
            void storage.saveGreetingPrefs({ maxChars: value })
          }}
          onSelectSkill={(skillId) => {
            setSelectedSkillId(skillId)
            void storage.saveSelectedSkillId(skillId)
          }}
          visionConfig={visionConfig}
          searchOverride={searchModelConfig}
          resolvedSearchConfig={resolveModelConfig(config, searchModelConfig)}
          onSaveCapabilities={(vision, search) => {
            setVisionConfig(vision)
            setSearchModelConfig(search)
            void (vision ? storage.saveVisionConfig(vision) : storage.removeVisionConfig())
            void (search ? storage.saveSearchModelConfig(search) : storage.removeSearchModelConfig())
          }}
          onChangePoints={(points) => {
            if (!profile) return
            const next = { ...profile, points }
            setProfile(next)
            void storage.saveProfile(next)
          }}
          onSaveConfig={(next) => {
            setConfig(next)
            void storage.saveConfig(next)
          }}
          onClearAll={async () => {
            await storage.clearAll()
            setConfig(null)
            setProfile(null)
            setVisionConfig(null)
            setSearchModelConfig(null)
            setSelectedSkillId(DEFAULT_SKILL.id)
          }}
          onResumeExtracted={async (resumeRaw, source) => {
            const drafts = await extractPoints(config, resumeRaw)
            const next: Profile = {
              resumeRaw,
              points: buildPoints(drafts),
              updatedAt: Date.now(),
              resumeSource: source,
            }
            setProfile(next)
            await storage.saveProfile(next)
          }}
        />
      </div>
    </WidgetShell>
  )
}

interface MainScreenProps {
  config: Config
  profile: Profile | null
  skill: Skill
  maxChars: number
  onMaxCharsChange: (value: number) => void
  onSelectSkill: (skillId: string) => void
  visionConfig: CapabilityConfig | null
  searchOverride: CapabilityConfig | null
  resolvedSearchConfig: ResolvedModelConfig
  onSaveCapabilities: (vision: CapabilityConfig | null, search: CapabilityConfig | null) => void
  onChangePoints: (points: Point[]) => void
  onSaveConfig: (config: Config) => void
  onClearAll: () => Promise<void>
  onResumeExtracted: (resumeRaw: string, source?: ResumeSource) => Promise<void>
}

function MainScreen({
  config,
  profile,
  skill,
  maxChars,
  onMaxCharsChange,
  onSelectSkill,
  visionConfig,
  searchOverride,
  resolvedSearchConfig,
  onSaveCapabilities,
  onChangePoints,
  onSaveConfig,
  onClearAll,
  onResumeExtracted,
}: MainScreenProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [recordsOpen, setRecordsOpen] = useState(false)
  const [pointsOpen, setPointsOpen] = useState(false)
  const [skillsOpen, setSkillsOpen] = useState(false)
  const [resumeOpen, setResumeOpen] = useState(false)
  const [jd, setJd] = useState('')
  const [stage, setStage] = useState<GenerateStage>('idle')
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lastCallIdsRef = useRef<string[]>([])
  const [recordDraft, setRecordDraft] = useState<{ greeting: string; callLogIds: string[] } | null>(null)
  const [recordSaved, setRecordSaved] = useState(false)

  const points = profile?.points ?? []
  const selectedCount = points.filter((p) => p.selected).length
  const busy = stage === 'generating' || stage === 'retrying'
  const canGenerate = selectedCount > 0 && jd.trim().length > 0 && !busy

  async function generate() {
    if (busy) return
    setError(null)
    setStage('generating')
    lastCallIdsRef.current = []
    setRecordSaved(false)
    try {
      const text = await generateGreeting({
        config,
        points: points.filter((p) => p.selected),
        jd,
        skill,
        maxChars,
        onRetrying: () => setStage('retrying'),
        onCallLogged: (log) => lastCallIdsRef.current.push(log.id),
      })
      setResult(text)
      setStage('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败，请重试')
      setStage('idle')
    }
  }

  async function captureJd(): Promise<string | null> {
    const imageDataUrl = await captureJdImage()
    if (!imageDataUrl) return null
    return extractJdFromImage({
      main: config,
      visionConfig,
      imageDataUrl,
      onCallLogged: (log) => lastCallIdsRef.current.push(log.id),
    })
  }

  return (
    <>
      <header className="app-header">
        <div className="brand">
          <span className="brand-dot" />
          <span className="brand-name">哈喽offer~</span>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRecordsOpen(true)}>
            投递记录
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSettingsOpen(true)}>
            模型配置
          </button>
        </div>
      </header>
      <main className="app-scroll">
        <button
          type="button"
          className="points-trigger"
          onClick={() => (profile ? setPointsOpen(true) : setResumeOpen(true))}
        >
          <span className="points-trigger-main">
            <span className="points-trigger-title">{profile ? '核心竞争点' : '导入简历'}</span>
            <span className="points-trigger-sub">
              {profile
                ? `已选 ${selectedCount}/${points.length} 条 · 点击管理：添加 / 选择 / 删除`
                : '上传 PDF / Word 或粘贴文本，提取 3~5 条核心竞争点'}
            </span>
          </span>
          <span className="chevron">›</span>
        </button>
        <GeneratePanel
          jd={jd}
          onJdChange={setJd}
          maxChars={maxChars}
          onMaxCharsChange={onMaxCharsChange}
          stage={stage}
          result={result}
          error={error}
          canGenerate={canGenerate}
          onGenerate={generate}
          onOpenSkills={() => setSkillsOpen(true)}
          onSaveRecord={(greeting) => setRecordDraft({ greeting, callLogIds: [...lastCallIdsRef.current] })}
          recordSaved={recordSaved}
          canCapture={isCaptureSupported()}
          onCaptureJd={captureJd}
        />
      </main>
      <footer className="app-footer">
        隐私说明：简历、JD 与投递记录仅保存在本机；识图时会把截图发送给识图模型，查询公司信息时会把公司名发送给联网查询服务。
      </footer>

      {skillsOpen && (
        <SkillDialog selectedId={skill.id} onSelect={onSelectSkill} onClose={() => setSkillsOpen(false)} />
      )}

      {recordDraft && (
        <RecordDialog
          initialGreeting={recordDraft.greeting}
          callLogIds={recordDraft.callLogIds}
          skillId={skill.id}
          onClose={() => setRecordDraft(null)}
          onSaved={() => {
            setRecordDraft(null)
            setRecordSaved(true)
          }}
        />
      )}

      {pointsOpen && profile && (
        <PointsDialog
          points={profile.points}
          onChange={onChangePoints}
          onReextract={() => setResumeOpen(true)}
          onClose={() => setPointsOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsDialog
          config={config}
          visionConfig={visionConfig}
          searchModelConfig={searchOverride}
          onSave={(nextConfig, nextVision, nextSearch) => {
            onSaveConfig(nextConfig)
            onSaveCapabilities(nextVision, nextSearch)
            setSettingsOpen(false)
          }}
          onClose={() => setSettingsOpen(false)}
          onClearAll={onClearAll}
        />
      )}

      {recordsOpen && <RecordsDialog searchModelConfig={resolvedSearchConfig} onClose={() => setRecordsOpen(false)} />}

      {resumeOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={profile ? '重新提取竞争点' : '导入简历'}>
          <div className="modal">
            <div className="modal-head">
              <h2 className="modal-title">{profile ? '重新提取竞争点' : '导入简历'}</h2>
              <button type="button" className="btn-icon" aria-label="关闭简历导入" onClick={() => setResumeOpen(false)}>
                ×
              </button>
            </div>
            <p className="modal-sub">
              {profile
                ? `将覆盖当前已编辑的竞争点。${profile.resumeSource?.fileName ? `当前来源：${profile.resumeSource.fileName}。` : ''}`
                : '上传 PDF / Word（.docx）或直接粘贴，首次导入会自动提取核心竞争点。'}
            </p>
            <ResumeForm
              initialText={profile?.resumeRaw ?? ''}
              submitLabel={profile ? '重新提取' : '提取竞争点'}
              onExtract={async (text, source) => {
                await onResumeExtracted(text, source)
                setResumeOpen(false)
              }}
            />
          </div>
        </div>
      )}
    </>
  )
}