import { describe, expect, it, vi, beforeEach } from 'vitest'
import { acceptResumeFile, FileParseError, MAX_RESUME_FILE_BYTES, parseResumeFile } from './fileParse'
import type { FileParseErrorCode } from '../types'

const pdfjsMock = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}))

const mammothMock = vi.hoisted(() => ({
  extractRawText: vi.fn(),
}))

vi.mock('pdfjs-dist', () => pdfjsMock)
vi.mock('mammoth/mammoth.browser.js', () => ({ default: mammothMock }))

function fakeFile(name: string, content = '足够长的简历内容'.repeat(10)): File {
  const bytes = new TextEncoder().encode(content)
  return {
    name,
    size: bytes.byteLength,
    arrayBuffer: async () => bytes.buffer,
  } as unknown as File
}

function pdfTask(pages: string[][], numPages = pages.length) {
  return {
    promise: Promise.resolve({
      numPages,
      getPage: async (n: number) => ({
        getTextContent: async () => ({
          items: pages[n - 1].map((str, i) => ({ str, transform: [1, 0, 0, 1, 40 + i * 50, 700], height: 12 })),
        }),
      }),
    }),
    destroy: vi.fn(async () => {}),
  }
}

function pdfError(name: string) {
  const err = new Error(name)
  err.name = name
  return err
}

async function expectCode(promise: Promise<unknown>, code: FileParseErrorCode) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err).toBeInstanceOf(FileParseError)
  expect((err as FileParseError).code).toBe(code)
  return err as FileParseError
}

beforeEach(() => {
  pdfjsMock.getDocument.mockReset()
  mammothMock.extractRawText.mockReset()
})

describe('acceptResumeFile', () => {
  it('按扩展名识别，大小写无关', () => {
    expect(acceptResumeFile('李明轩-简历.PDF')).toBe('pdf')
    expect(acceptResumeFile('resume.docx')).toBe('docx')
  })

  it('拒绝 .doc、其他格式与伪装扩展名', () => {
    expect(acceptResumeFile('resume.doc')).toBeNull()
    expect(acceptResumeFile('resume.txt')).toBeNull()
    expect(acceptResumeFile('resume.pdf.exe')).toBeNull()
    expect(acceptResumeFile('resume')).toBeNull()
  })
})

describe('parseResumeFile 守卫', () => {
  it('超过体积上限直接拒绝', async () => {
    const file = { ...fakeFile('big.pdf'), size: MAX_RESUME_FILE_BYTES + 1 } as File
    const err = await expectCode(parseResumeFile(file), 'too-large')
    expect(err.message).toContain('10MB')
  })

  it('.doc 给出另存为 .docx 的提示', async () => {
    const err = await expectCode(parseResumeFile(fakeFile('旧简历.doc')), 'legacy-doc')
    expect(err.message).toContain('.docx')
  })

  it('不支持的格式给出格式提示', async () => {
    await expectCode(parseResumeFile(fakeFile('resume.txt')), 'unsupported-type')
  })
})

describe('parseResumeFile PDF', () => {
  it('多页文本按页提取并回传页数', async () => {
    pdfjsMock.getDocument.mockReturnValue(
      pdfTask([
        ['第一页', '八年 Web 前端经验，主导千万级 DAU 产品架构升级'],
        ['第二页', '教育背景：华东师范大学计算机科学与技术本科'],
      ]),
    )
    const result = await parseResumeFile(fakeFile('简历.pdf'))
    expect(result.kind).toBe('pdf')
    expect(result.fileName).toBe('简历.pdf')
    expect(result.pages).toBe(2)
    expect(result.text).toContain('第一页 八年 Web 前端经验')
    expect(result.text).toContain('第二页 教育背景')
    expect(result.charCount).toBeGreaterThan(0)
  })

  it('提取后销毁加载任务', async () => {
    const task = pdfTask([['内容足够长'.repeat(5)]])
    pdfjsMock.getDocument.mockReturnValue(task)
    await parseResumeFile(fakeFile('简历.pdf'))
    expect(task.destroy).toHaveBeenCalled()
  })

  it('无文字层（扫描件）判定为 no-text-layer', async () => {
    pdfjsMock.getDocument.mockReturnValue(pdfTask([[], []]))
    const err = await expectCode(parseResumeFile(fakeFile('扫描件.pdf')), 'no-text-layer')
    expect(err.message).toContain('扫描件')
  })

  it('加密 PDF 映射为 encrypted', async () => {
    pdfjsMock.getDocument.mockReturnValue({
      promise: Promise.reject(pdfError('PasswordException')),
      destroy: vi.fn(async () => {}),
    })
    const err = await expectCode(parseResumeFile(fakeFile('加密.pdf')), 'encrypted')
    expect(err.message).toContain('加密')
  })

  it('内容与扩展名不符映射为 corrupt', async () => {
    pdfjsMock.getDocument.mockReturnValue({
      promise: Promise.reject(pdfError('InvalidPDFException')),
      destroy: vi.fn(async () => {}),
    })
    await expectCode(parseResumeFile(fakeFile('假简历.pdf')), 'corrupt')
  })

  it('失败时同样销毁加载任务', async () => {
    const task = { promise: Promise.reject(pdfError('InvalidPDFException')), destroy: vi.fn(async () => {}) }
    pdfjsMock.getDocument.mockReturnValue(task)
    await parseResumeFile(fakeFile('坏文件.pdf')).catch(() => {})
    expect(task.destroy).toHaveBeenCalled()
  })
})

describe('parseResumeFile DOCX', () => {
  it('用 mammoth 提取纯文本', async () => {
    mammothMock.extractRawText.mockResolvedValue({
      value: '陈静 · 产品经理\n\n北京大学 信息管理 硕士\n\n负责教务管理系统，排课耗时从 3 小时降至 8 分钟',
      messages: [],
    })
    const result = await parseResumeFile(fakeFile('简历.docx'))
    expect(result.kind).toBe('docx')
    expect(result.text).toContain('陈静')
    expect(result.pages).toBeUndefined()
    expect(mammothMock.extractRawText).toHaveBeenCalledWith({ arrayBuffer: expect.anything() })
  })

  it('内容不是合法 docx 时映射为 corrupt', async () => {
    mammothMock.extractRawText.mockRejectedValue(new Error('Can not find end of central directory'))
    await expectCode(parseResumeFile(fakeFile('假简历.docx')), 'corrupt')
  })

  it('提取结果为空时判定为 empty-document', async () => {
    mammothMock.extractRawText.mockResolvedValue({ value: '  \n  ', messages: [] })
    await expectCode(parseResumeFile(fakeFile('空简历.docx')), 'empty-document')
  })
})