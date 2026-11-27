export interface Config {
  baseUrl: string
  model: string
  apiKey: string
}

export interface CapabilityConfig {
  baseUrl?: string
  model?: string
  apiKey?: string
}

export interface ResolvedModelConfig {
  baseUrl: string
  model: string
  apiKey: string
}

export interface Point {
  id: string
  title: string
  content: string
  selected: boolean
}

export type ResumeFileKind = 'pdf' | 'docx'

export interface ResumeSource {
  kind: 'paste' | ResumeFileKind
  fileName?: string
}

export interface ParsedResumeFile {
  kind: ResumeFileKind
  fileName: string
  text: string
  charCount: number
  pages?: number
}

export type FileParseErrorCode =
  | 'too-large'
  | 'legacy-doc'
  | 'unsupported-type'
  | 'no-text-layer'
  | 'empty-document'
  | 'encrypted'
  | 'corrupt'
  | 'read-failed'

export interface Profile {
  resumeRaw: string
  points: Point[]
  updatedAt: number
  resumeSource?: ResumeSource
}

export interface Skill {
  id: string
  name: string
  description: string
  instructions: string
  builtin: boolean
}

export type GenerateStage = 'idle' | 'generating' | 'retrying' | 'done'

export interface GreetingPrefs {
  maxChars: number
}

export interface ApplicationRecord {
  id: string
  company: string
  jobTitle?: string
  greeting: string
  skillId: string
  createdAt: number
  callLogIds: string[]
}

export type CallKind = 'extract' | 'generate' | 'retry' | 'search' | 'companyInfo' | 'vision'

export interface CallLog {
  id: string
  kind: CallKind
  ok: boolean
  durationMs: number
  promptTokens?: number
  completionTokens?: number
  createdAt: number
}

export interface CompanySource {
  title: string
  url: string
}

export interface CompanyProfile {
  name: string
  summary: string
  sources: CompanySource[]
  updatedAt: number
}