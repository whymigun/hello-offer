import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { FileParseErrorCode, ParsedResumeFile, ResumeFileKind } from '../types'
import { countChars } from '../utils/countChars'
import { reassemblePdfLines } from '../utils/pdfLines'

export const MAX_RESUME_FILE_BYTES = 10 * 1024 * 1024

const MIN_TEXT_CHARS = 20

export class FileParseError extends Error {
  readonly code: FileParseErrorCode

  constructor(code: FileParseErrorCode, message: string) {
    super(message)
    this.name = 'FileParseError'
    this.code = code
  }
}

interface MammothBrowser {
  extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }>
}

export function acceptResumeFile(name: string): ResumeFileKind | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf')) return 'pdf'
  if (lower.endsWith('.docx')) return 'docx'
  return null
}

export async function parseResumeFile(file: File): Promise<ParsedResumeFile> {
  if (file.size > MAX_RESUME_FILE_BYTES) {
    throw new FileParseError('too-large', '文件超过 10MB，请压缩后重试')
  }
  if (file.name.toLowerCase().endsWith('.doc')) {
    throw new FileParseError('legacy-doc', '暂不支持 .doc 格式，请在 Word 里另存为 .docx 后再试')
  }
  const kind = acceptResumeFile(file.name)
  if (!kind) {
    throw new FileParseError('unsupported-type', '只支持 PDF 和 Word（.docx）文件')
  }

  const { text, pages } = kind === 'pdf' ? await parsePdf(file) : { text: await parseDocx(file) }

  if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) {
    throw kind === 'pdf'
      ? new FileParseError('no-text-layer', '这个 PDF 没有文字层（可能是扫描件），请直接粘贴简历文字')
      : new FileParseError('empty-document', '这个 Word 文件里没有可用文字，请确认内容后重试')
  }

  return { kind, fileName: file.name, text, charCount: countChars(text), pages }
}

async function parsePdf(file: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await task.promise
    const pages: string[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      pages.push(reassemblePdfLines(content.items))
    }
    return { text: pages.filter(Boolean).join('\n\n'), pages: doc.numPages }
  } catch (error) {
    throw toPdfError(error)
  } finally {
    await task.destroy().catch(() => {})
  }
}

function toPdfError(error: unknown): FileParseError {
  const name = error instanceof Error ? error.name : ''
  if (name === 'PasswordException') {
    return new FileParseError('encrypted', '该 PDF 已加密，请先解除密码后再试')
  }
  if (name === 'InvalidPDFException') {
    return new FileParseError('corrupt', '文件内容与扩展名不符或已损坏，请更换文件')
  }
  return new FileParseError('read-failed', '文件无法读取，请重试或换一份')
}

async function parseDocx(file: File): Promise<string> {
  const mod = await import('mammoth/mammoth.browser.js')
  const mammoth: MammothBrowser = mod.default ?? (mod as unknown as MammothBrowser)
  try {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    return result.value
  } catch {
    throw new FileParseError('corrupt', '文件内容与扩展名不符或已损坏，请更换文件')
  }
}