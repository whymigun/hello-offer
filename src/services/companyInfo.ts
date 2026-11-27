import type { CallLog, CompanyProfile, ResolvedModelConfig } from '../types'
import { fetchCompanySummary } from './search'
import { storage } from './storage'
import { sanitizeText } from '../utils/sanitizeText'

export interface CompanyInfoInput {
  company: string
  config: ResolvedModelConfig
  forceRefresh?: boolean
  onCallLogged?: (log: CallLog) => void
}

export async function getCompanyProfile(input: CompanyInfoInput): Promise<CompanyProfile> {
  const name = sanitizeText(input.company)
  if (!name) throw new Error('请填写公司名称')

  const profiles = (await storage.getCompanyProfiles()) ?? []

  if (!input.forceRefresh) {
    const hit = profiles.find((profile) => profile.name === name)
    if (hit) return hit
  }

  const { summary, sources } = await fetchCompanySummary({
    config: input.config,
    company: name,
    onCallLogged: input.onCallLogged,
  })

  const profile: CompanyProfile = {
    name,
    summary,
    sources,
    updatedAt: Date.now(),
  }
  const next = [...profiles.filter((item) => item.name !== name), profile]
  await storage.saveCompanyProfiles(next)
  return profile
}