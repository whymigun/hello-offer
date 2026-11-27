import type { CapabilityConfig, Config, ResolvedModelConfig } from '../types'

export type SearchProviderKind = 'deepseek' | 'qwen' | 'unsupported'

export function normalizeCapabilityConfig(value: CapabilityConfig): CapabilityConfig | null {
  const next: CapabilityConfig = {}
  const baseUrl = value.baseUrl?.trim()
  const model = value.model?.trim()
  const apiKey = value.apiKey?.trim()
  if (baseUrl) next.baseUrl = baseUrl
  if (model) next.model = model
  if (apiKey) next.apiKey = apiKey
  return Object.keys(next).length > 0 ? next : null
}

export function resolveModelConfig(main: Config, override: CapabilityConfig | null): ResolvedModelConfig {
  return {
    baseUrl: override?.baseUrl?.trim() || main.baseUrl,
    model: override?.model?.trim() || main.model,
    apiKey: override?.apiKey?.trim() || main.apiKey,
  }
}

export function detectSearchProvider(baseUrl: string): SearchProviderKind {
  let host = ''
  try {
    host = new URL(baseUrl.trim()).hostname.toLowerCase()
  } catch {
    return 'unsupported'
  }
  if (host === 'deepseek.com' || host.endsWith('.deepseek.com')) return 'deepseek'
  if (host === 'aliyuncs.com' || host.endsWith('.aliyuncs.com')) return 'qwen'
  return 'unsupported'
}