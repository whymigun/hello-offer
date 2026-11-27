import { useState } from 'react'
import type { CapabilityConfig, Config } from '../types'
import { normalizeCapabilityConfig } from '../utils/capability'
import CapabilityFields from './CapabilityFields'
import SettingsForm from './SettingsForm'

interface Props {
  onSubmit: (config: Config, visionConfig: CapabilityConfig | null, searchModelConfig: CapabilityConfig | null) => void
}

export default function SetupScreen({ onSubmit }: Props) {
  const [open, setOpen] = useState(false)
  const [vision, setVision] = useState<CapabilityConfig>({})
  const [searchModel, setSearchModel] = useState<CapabilityConfig>({})

  return (
    <div className="screen">
      <h1 className="screen-title">欢迎使用「哈喽offer~」</h1>
      <p className="screen-sub">
        先完成模型配置（仅保存在本机，不会上传）。之后粘贴一次简历，就可以按岗位生成 50
        字以内的 HR 打招呼语。
      </p>
      <button type="button" className="btn btn-primary btn-block" onClick={() => setOpen(true)}>
        模型配置
      </button>
      <p className="section-hint">配置完成后即可开始提取竞争点</p>
      <p className="section-hint">
        提示：qwen3.8-flash（通义百炼）与 deepseek-flash（DeepSeek）单个模型即可同时覆盖三项能力；识图与联网查询模型可在下方单独填写，留空则继承主模型。
      </p>
      <p className="privacy">隐私说明：简历与 JD 仅用于本机生成，不保存到任何服务器。</p>

      {open && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="模型配置">
          <div className="modal">
            <div className="modal-head">
              <h2 className="modal-title">模型配置</h2>
              <button type="button" className="btn-icon" aria-label="关闭模型配置" onClick={() => setOpen(false)}>
                ×
              </button>
            </div>
            <SettingsForm
              submitLabel="保存配置"
              onSubmit={(config) => {
                onSubmit(config, normalizeCapabilityConfig(vision), normalizeCapabilityConfig(searchModel))
              }}
            >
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
            </SettingsForm>
          </div>
        </div>
      )}
    </div>
  )
}