export const DEFAULT_MAX_GREETING_CHARS = 50
export const MIN_MAX_GREETING_CHARS = 1
export const HARD_MAX_GREETING_CHARS = 200

export function countChars(text: string): number {
  return [...text.trim()].length
}

export function clampMaxChars(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_MAX_GREETING_CHARS
  const rounded = Math.round(value)
  return Math.min(HARD_MAX_GREETING_CHARS, Math.max(MIN_MAX_GREETING_CHARS, rounded))
}
