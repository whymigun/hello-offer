import type {
  ApplicationRecord,
  CallLog,
  CapabilityConfig,
  CompanyProfile,
  Config,
  GreetingPrefs,
  Profile,
} from '../types'

const CONFIG_KEY = 'config'
const PROFILE_KEY = 'profile'
const WIDGET_KEY = 'widgetLayout'
const RECORDS_KEY = 'records'
const CALL_LOGS_KEY = 'callLogs'
const COMPANY_PROFILES_KEY = 'companyProfiles'
const VISION_CONFIG_KEY = 'visionConfig'
const SEARCH_MODEL_CONFIG_KEY = 'searchModelConfig'
const LEGACY_SEARCH_CONFIG_KEY = 'searchConfig'
const SELECTED_SKILL_KEY = 'selectedSkillId'
const GREETING_PREFS_KEY = 'greetingPrefs'

export interface WidgetPosition {
  x: number
  y: number
}

export interface WidgetLayout {
  launcher: WidgetPosition
  window: WidgetPosition
}

const isExtension = typeof chrome !== 'undefined' && !!chrome.storage?.local

async function read<T>(key: string): Promise<T | null> {
  if (isExtension) {
    const result = await chrome.storage.local.get(key)
    return (result[key] as T) ?? null
  }
  const raw = localStorage.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

async function write(key: string, value: unknown): Promise<void> {
  if (isExtension) {
    await chrome.storage.local.set({ [key]: value })
    return
  }
  localStorage.setItem(key, JSON.stringify(value))
}

export const storage = {
  getConfig: () => read<Config>(CONFIG_KEY),
  saveConfig: (config: Config) => write(CONFIG_KEY, config),
  getProfile: () => read<Profile>(PROFILE_KEY),
  saveProfile: (profile: Profile) => write(PROFILE_KEY, profile),
  getWidgetLayout: () => read<WidgetLayout>(WIDGET_KEY),
  saveWidgetLayout: (layout: WidgetLayout) => write(WIDGET_KEY, layout),
  getRecords: () => read<ApplicationRecord[]>(RECORDS_KEY),
  saveRecords: (records: ApplicationRecord[]) => write(RECORDS_KEY, records),
  getCallLogs: () => read<CallLog[]>(CALL_LOGS_KEY),
  saveCallLogs: (logs: CallLog[]) => write(CALL_LOGS_KEY, logs),
  getCompanyProfiles: () => read<CompanyProfile[]>(COMPANY_PROFILES_KEY),
  saveCompanyProfiles: (profiles: CompanyProfile[]) => write(COMPANY_PROFILES_KEY, profiles),
  getVisionConfig: () => read<CapabilityConfig>(VISION_CONFIG_KEY),
  saveVisionConfig: (config: CapabilityConfig) => write(VISION_CONFIG_KEY, config),
  getSearchModelConfig: () => read<CapabilityConfig>(SEARCH_MODEL_CONFIG_KEY),
  saveSearchModelConfig: (config: CapabilityConfig) => write(SEARCH_MODEL_CONFIG_KEY, config),
  async removeVisionConfig(): Promise<void> {
    if (isExtension) {
      await chrome.storage.local.remove(VISION_CONFIG_KEY)
      return
    }
    localStorage.removeItem(VISION_CONFIG_KEY)
  },
  async removeSearchModelConfig(): Promise<void> {
    if (isExtension) {
      await chrome.storage.local.remove(SEARCH_MODEL_CONFIG_KEY)
      return
    }
    localStorage.removeItem(SEARCH_MODEL_CONFIG_KEY)
  },
  async removeLegacySearchConfig(): Promise<void> {
    if (isExtension) {
      await chrome.storage.local.remove(LEGACY_SEARCH_CONFIG_KEY)
      return
    }
    localStorage.removeItem(LEGACY_SEARCH_CONFIG_KEY)
  },
  getSelectedSkillId: () => read<string>(SELECTED_SKILL_KEY),
  saveSelectedSkillId: (skillId: string) => write(SELECTED_SKILL_KEY, skillId),
  getGreetingPrefs: () => read<GreetingPrefs>(GREETING_PREFS_KEY),
  saveGreetingPrefs: (prefs: GreetingPrefs) => write(GREETING_PREFS_KEY, prefs),
  async clearAll(): Promise<void> {
    if (isExtension) {
      await chrome.storage.local.clear()
      return
    }
    localStorage.clear()
  },
}