import type { CapabilityConfig } from '../types'

interface Props {
  prefix: string
  value: CapabilityConfig
  onChange: (next: CapabilityConfig) => void
}

export default function CapabilityFields({ prefix, value, onChange }: Props) {
  return (
    <>
      <label>
        {prefix}接口地址
        <input
          type="text"
          value={value.baseUrl ?? ''}
          onChange={(event) => onChange({ ...value, baseUrl: event.target.value })}
          placeholder="留空继承主配置，例如 https://dashscope.aliyuncs.com/compatible-mode/v1"
        />
      </label>
      <label>
        {prefix}模型名
        <input
          type="text"
          value={value.model ?? ''}
          onChange={(event) => onChange({ ...value, model: event.target.value })}
          placeholder="留空继承主配置，例如 qwen3.8-flash / deepseek-flash"
        />
      </label>
      <label>
        {prefix} API Key
        <input
          type="password"
          value={value.apiKey ?? ''}
          onChange={(event) => onChange({ ...value, apiKey: event.target.value })}
          placeholder="留空继承主配置"
          autoComplete="off"
        />
      </label>
    </>
  )
}