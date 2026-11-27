export function sanitizeText(value: string): string {
  return value
    .replace(/[\u200B\u200C\u200D]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}