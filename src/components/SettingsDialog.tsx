import { useState } from 'react'
import type { FormEvent } from 'react'
import type { CapabilityConfig, Config } from '../types'
import { normalizeCapabilityConfig } from '../utils/capability'
import CapabilityFields from './CapabilityFields'

interface Props {
  config: Config
  visionConfig: CapabilityConfig | null
  searchModelConfig: CapabilityConfig | null
  onSave: (config: Config, visionConfig: CapabilityConfig | null, searchModelConfig: CapabilityConfig | null) => void
  onClose: () => void
  onClearAll: () => void | Promise<void>
}

export default function SettingsDialog({
  config,
  visionConfig,
  searchModelConfig,
  onSave,
  onClose,
  onClearAll,
}: Props) {
  const [baseUrl, setBaseUrl] = useState(config.baseUrl)
  const [model, setModel] = useState(config.model)
  const [apiKey, setApiKey] = useState(config.apiKey)
  const [vision, setVision] = useState<CapabilityConfig>(visionConfig ?? {})
  const [searchModel, setSearchModel] = useState<CapabilityConfig>(searchModelConfig ?? {})
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!baseUrl.trim() || !model.trim() || !apiKey.trim()) {
      setError('请完整填写接口地址、模型名和 API Key')
      return
    }
    setError(null)
    onSave(
      { baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim() },
      normalizeCapabilityConfig(vision),
      normalizeCapabilityConfig(searchModel),
    )
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="模型配置">
      <div className="modal">
        <div className="modal-head">
          <h2 className="modal-title">模型配置</h2>
          <button type="button" className="btn-icon" aria-label="关闭模型配置" onClick={onClose}>
            ×
          </button>
        </div>
        <form className="settings-form" onSubmit={submit}>
          <h3 className="section-title">主模型（招呼语生成）</h3>
          <label>
            接口地址
            <input
              type="text"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="https://api.deepseek.com/v1"
            />
          </label>
          <label>
            模型名
            <input
              type="text"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="deepseek-chat / qwen-plus / gpt-4o-mini"
            />
          </label>
          <label>
            API Key
            <input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="sk-..."
              autoComplete="off"
            />
          </label>

          <div className="settings-section">
            <h3 className="section-title">识图模型（可选）</h3>
            <p className="section-hint">
              截图识别 JD 时使用；需支持图片输入的模型，如 qwen3.8-flash、deepseek-flash。留空则使用主模型配置。
            </p>
            <CapabilityFields prefix="识图" value={vision} onChange={setVision} />
          </div>

          <div className="settings-section">
            <h3 className="section-title">联网查询模型（可选）</h3>
            <p className="section-hint">
              查询公司信息时使用；目前支持 DeepSeek 与通义百炼（qwen3.8-flash），其他厂商会在使用时提示切换。留空则使用主模型配置。
            </p>
            <CapabilityFields prefix="联网查询" value={searchModel} onChange={setSearchModel} />
          </div>

          <p className="section-hint">
            提示：qwen3.8-flash（通义百炼）与 deepseek-flash（DeepSeek）单个模型即可同时覆盖招呼语生成、截图识图与联网查询。
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary">
            保存配置
          </button>
        </form>
        <button
          type="button"
          className="btn btn-danger btn-block"
          onClick={() => {
            if (window.confirm('确定清除全部本地数据（配置、简历、竞争点、投递记录、公司信息）？')) {
              void onClearAll()
            }
          }}
        >
          清除我的数据
        </button>
      </div>
    </div>
  )
}