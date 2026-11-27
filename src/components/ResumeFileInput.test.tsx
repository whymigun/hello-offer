import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import ResumeFileInput from './ResumeFileInput'
import { parseResumeFile } from '../services/fileParse'
import type { ParsedResumeFile } from '../types'

vi.mock('../services/fileParse', () => ({ parseResumeFile: vi.fn() }))

const mockedParse = vi.mocked(parseResumeFile)

const PARSED: ParsedResumeFile = {
  kind: 'pdf',
  fileName: '李明轩-简历.pdf',
  text: '八年 Web 前端经验，主导过千万级 DAU 产品的架构升级',
  charCount: 26,
  pages: 2,
}

function pdfFile() {
  return new File(['x'], '李明轩-简历.pdf', { type: 'application/pdf' })
}

beforeEach(() => {
  mockedParse.mockReset()
})

describe('ResumeFileInput', () => {
  it('选择文件后解析并回传结果，显示解析状态', async () => {
    mockedParse.mockResolvedValue(PARSED)
    const onParsed = vi.fn()
    render(<ResumeFileInput onParsed={onParsed} />)

    fireEvent.change(screen.getByLabelText('选择简历文件'), { target: { files: [pdfFile()] } })

    await waitFor(() => expect(onParsed).toHaveBeenCalledWith(PARSED))
    expect(screen.getByText(/已解析 李明轩-简历\.pdf（2 页 · 26 字）/)).toBeInTheDocument()
  })

  it('解析失败时显示中文错误且不回调', async () => {
    mockedParse.mockRejectedValue(new Error('暂不支持 .doc 格式，请在 Word 里另存为 .docx 后再试'))
    const onParsed = vi.fn()
    render(<ResumeFileInput onParsed={onParsed} />)

    fireEvent.change(screen.getByLabelText('选择简历文件'), { target: { files: [new File(['x'], '旧简历.doc')] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('.docx')
    expect(onParsed).not.toHaveBeenCalled()
  })

  it('拖拽文件到区域同样触发解析', async () => {
    mockedParse.mockResolvedValue(PARSED)
    const onParsed = vi.fn()
    const { container } = render(<ResumeFileInput onParsed={onParsed} />)

    fireEvent.drop(container.firstElementChild!, { dataTransfer: { files: [pdfFile()] } })

    await waitFor(() => expect(onParsed).toHaveBeenCalledWith(PARSED))
  })

  it('禁用时按钮与文件选择不可用', () => {
    render(<ResumeFileInput onParsed={vi.fn()} disabled />)
    expect(screen.getByRole('button', { name: '上传 PDF / Word 简历' })).toBeDisabled()
    expect(screen.getByLabelText('选择简历文件')).toBeDisabled()
  })
})