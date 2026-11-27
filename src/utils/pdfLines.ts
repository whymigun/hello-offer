const LINE_BUCKET = 5

interface LinePart {
  x: number
  str: string
}

export interface PdfTextItemLike {
  str?: unknown
  transform?: unknown
}

export function reassemblePdfLines(items: ReadonlyArray<unknown>): string {
  const buckets = new Map<number, LinePart[]>()

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as PdfTextItemLike
    if (typeof item.str !== 'string' || !Array.isArray(item.transform)) continue
    const str = item.str.trim()
    if (!str) continue
    const x = item.transform[4]
    const y = item.transform[5]
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue

    const key = Math.round(y / LINE_BUCKET)
    const part = { x, str }
    const bucket = buckets.get(key)
    if (bucket) bucket.push(part)
    else buckets.set(key, [part])
  }

  return [...buckets.values()]
    .map((parts) =>
      parts
        .sort((a, b) => a.x - b.x)
        .map((part) => part.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')
}