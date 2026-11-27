import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import GeneratePanel from './GeneratePanel'

interface HarnessProps {
  canCapture?: boolean
  initialJd?: string
  onCaptureJd: () => Promise<string | null>
}

function Harness({ canCapture = true, initialJd = '', onCaptureJd }: HarnessProps) {
  const [jd, setJd] = useState(initialJd)
  return (
    <GeneratePanel
      jd={jd}
      onJdChange={setJd}
      maxChars={50}
      onMaxCharsChange={() => {}}
      stage="idle"
      result={null}
      error={null}
      canGenerate={false}
      onGenerate={() => {}}
      onOpenSkills={() => {}}
      onSaveRecord={() => {}}
      recordSaved={false}
      canCapture={canCapture}
      onCaptureJd={onCaptureJd}
    />
  )
}

describe('GeneratePanel 截图识别', () => {
  it('不在扩展 iframe 中时不渲染截图入口', () => {
    render(<Harness canCapture={false} onCaptureJd={async () => null} />)
    expect(screen.queryByRole('button', { name: '截图识别' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('招聘信息（JD）')).toHaveAttribute(
      'placeholder',
      expect.stringContaining('粘贴到这里，例如'),
    )
  })

  it('点击截图识别后回填识别出的 JD', async () => {
    const user = userEvent.setup()
    const onCaptureJd = vi.fn(async () => '负责中台前端开发，要求 3 年以上 React 经验。')
    render(<Harness onCaptureJd={onCaptureJd} />)

    expect(screen.getByLabelText('招聘信息（JD）')).toHaveAttribute(
      'placeholder',
      expect.stringContaining('截图识别'),
    )
    await user.click(screen.getByRole('button', { name: '截图识别' }))

    expect(onCaptureJd).toHaveBeenCalledTimes(1)
    expect(await screen.findByDisplayValue('负责中台前端开发，要求 3 年以上 React 经验。')).toBeInTheDocument()
  })

  it('已有 JD 时需确认，取消则不再截图', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onCaptureJd = vi.fn(async () => '新识别内容')
    render(<Harness initialJd="已有内容" onCaptureJd={onCaptureJd} />)

    await user.click(screen.getByRole('button', { name: '截图识别' }))

    expect(confirmSpy).toHaveBeenCalled()
    expect(onCaptureJd).not.toHaveBeenCalled()
    expect(screen.getByLabelText('招聘信息（JD）')).toHaveValue('已有内容')
    confirmSpy.mockRestore()
  })

  it('用户取消框选时保留原有 JD', async () => {
    const user = userEvent.setup()
    const onCaptureJd = vi.fn(async () => null)
    render(<Harness onCaptureJd={onCaptureJd} />)

    await user.click(screen.getByRole('button', { name: '截图识别' }))

    expect(onCaptureJd).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('招聘信息（JD）')).toHaveValue('')
  })

  it('识别失败时展示错误横幅并可重试', async () => {
    const user = userEvent.setup()
    const onCaptureJd = vi
      .fn<() => Promise<string | null>>()
      .mockRejectedValueOnce(new Error('未识别到招聘信息，请重新框选 JD 区域'))
      .mockResolvedValueOnce('第二次识别的 JD')
    render(<Harness onCaptureJd={onCaptureJd} />)

    await user.click(screen.getByRole('button', { name: '截图识别' }))
    expect(await screen.findByText('未识别到招聘信息，请重新框选 JD 区域')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByDisplayValue('第二次识别的 JD')).toBeInTheDocument()
  })

  it('识别过程中按钮禁用并显示进度', async () => {
    const user = userEvent.setup()
    let resolveCapture: (value: string | null) => void = () => {}
    const onCaptureJd = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          resolveCapture = resolve
        }),
    )
    render(<Harness onCaptureJd={onCaptureJd} />)

    await user.click(screen.getByRole('button', { name: '截图识别' }))
    const pendingButton = screen.getByRole('button', { name: '识别中…' })
    expect(pendingButton).toBeDisabled()
    expect(screen.getByText('正在识别截图中的招聘信息…')).toBeInTheDocument()

    resolveCapture('识别完成的 JD')
    expect(await screen.findByDisplayValue('识别完成的 JD')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '截图识别' })).toBeEnabled()
  })
})