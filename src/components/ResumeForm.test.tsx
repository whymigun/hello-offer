import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import ResumeForm from './ResumeForm'
import { parseResumeFile } from '../services/fileParse'
import type { ParsedResumeFile } from '../types'

vi.mock('../services/fileParse', () => ({ parseResumeFile: vi.fn() }))

const mockedParse = vi.mocked(parseResumeFile)

const PARSED: ParsedResumeFile = {
  kind: 'docx',
  fileName: '陈静-简历.docx',
  text: '陈静 · 产品经理，负责教务管理系统，排课耗时从 3 小时降至 8 分钟',
  charCount: 30,
}

function docxFile() {
  return new File(['x'], '陈静-简历.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

beforeEach(() => {
  mockedParse.mockReset()
})

describe('ResumeForm 文件导入', () => {
  it('粘贴文本提交时来源标记为 paste', async () => {
    const onExtract = vi.fn().mockResolvedValue(undefined)
    render(<ResumeForm submitLabel="提取竞争点" onExtract={onExtract} />)

    fireEvent.change(screen.getByLabelText('简历文本'), { target: { value: '我的简历原文' } })
    fireEvent.click(screen.getByRole('button', { name: '提取竞争点' }))

    await waitFor(() => expect(onExtract).toHaveBeenCalledWith('我的简历原文', { kind: 'paste' }))
  })

  it('文件解析后回填文本框，提交时带上文件来源', async () => {
    mockedParse.mockResolvedValue(PARSED)
    const onExtract = vi.fn().mockResolvedValue(undefined)
    render(<ResumeForm submitLabel="提取竞争点" onExtract={onExtract} />)

    fireEvent.change(screen.getByLabelText('选择简历文件'), { target: { files: [docxFile()] } })

    const textarea = screen.getByLabelText('简历文本') as HTMLTextAreaElement
    await waitFor(() => expect(textarea.value).toBe(PARSED.text))

    fireEvent.click(screen.getByRole('button', { name: '提取竞争点' }))
    await waitFor(() =>
      expect(onExtract).toHaveBeenCalledWith(PARSED.text, { kind: 'docx', fileName: '陈静-简历.docx' }),
    )
  })

  it('已有内容时先确认：取消保留原文，替换后覆盖', async () => {
    mockedParse.mockResolvedValue(PARSED)
    render(<ResumeForm submitLabel="提取竞争点" onExtract={vi.fn().mockResolvedValue(undefined)} />)

    const textarea = screen.getByLabelText('简历文本') as HTMLTextAreaElement
    fireEvent.change(textarea, { target: { value: '手动粘贴的原内容' } })
    fireEvent.change(screen.getByLabelText('选择简历文件'), { target: { files: [docxFile()] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('覆盖已粘贴的内容')
    expect(textarea.value).toBe('手动粘贴的原内容')

    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.queryByText(/覆盖已粘贴的内容/)).not.toBeInTheDocument()
    expect(textarea.value).toBe('手动粘贴的原内容')

    fireEvent.change(screen.getByLabelText('选择简历文件'), { target: { files: [docxFile()] } })
    fireEvent.click(await screen.findByRole('button', { name: '替换' }))
    expect(textarea.value).toBe(PARSED.text)
  })

  it('解析失败时展示错误，文本框保持原样', async () => {
    mockedParse.mockRejectedValue(new Error('只支持 PDF 和 Word（.docx）文件'))
    render(<ResumeForm submitLabel="提取竞争点" onExtract={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('选择简历文件'), { target: { files: [new File(['x'], 'a.txt')] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('只支持 PDF 和 Word')
    expect((screen.getByLabelText('简历文本') as HTMLTextAreaElement).value).toBe('')
  })
})