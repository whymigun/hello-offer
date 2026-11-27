import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Config } from '../types'

interface Props {
  initial?: Config | null
  submitLabel: string
  onSubmit: (config: Config) => void
  /** 渲染在 API Key 之后、提交按钮之前的附加配置区，随本表单一起提交 */
  children?: ReactNode
}

export default function SettingsForm({ initial, submitLabel, onSubmit, children }: Props) {
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? '')
  const [model, setModel] = useState(initial?.model ?? '')
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? '')
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!baseUrl.trim() || !model.trim() || !apiKey.trim()) {
      setError('请完整填写接口地址、模型名和 API Key')
      return
    }
    setError(null)
    onSubmit({ baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim() })
  }

  return (
    <form className="settings-form" onSubmit={handleSubmit}>
      <label>
        接口地址
        <input
          type="text"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://api.deepseek.com/v1"
        />
      </label>
      <label>
        模型名
        <input
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="deepseek-chat / qwen-plus / gpt-4o-mini"
        />
      </label>
      <label>
        API Key
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="sk-..."
          autoComplete="off"
        />
      </label>
      {children}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary">
        {submitLabel}
      </button>
    </form>
  )
}