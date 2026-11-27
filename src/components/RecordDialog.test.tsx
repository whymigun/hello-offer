import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RecordDialog from './RecordDialog'
import { storage } from '../services/storage'

beforeEach(() => {
  localStorage.clear()
})

describe('RecordDialog', () => {
  it('公司名称为空时提示，不保存', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(
      <RecordDialog initialGreeting="您好" callLogIds={['l1']} skillId="greeting-default" onClose={() => {}} onSaved={onSaved} />,
    )

    await user.click(screen.getByRole('button', { name: '保存记录' }))

    expect(await screen.findByText('请填写公司名称')).toBeInTheDocument()
    expect(onSaved).not.toHaveBeenCalled()
    expect(await storage.getRecords()).toBeNull()
  })

  it('保存记录包含公司、岗位、招呼语与日志关联', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(
      <RecordDialog
        initialGreeting="您好，我有5年React经验"
        callLogIds={['l1', 'l2']}
        skillId="greeting-finance"
        onClose={() => {}}
        onSaved={onSaved}
      />,
    )

    await user.type(screen.getByLabelText('公司名称'), '  示例   科技  ')
    await user.type(screen.getByLabelText('岗位（可选）'), '前端工程师')
    await user.click(screen.getByRole('button', { name: '保存记录' }))

    expect(onSaved).toHaveBeenCalledTimes(1)
    const records = await storage.getRecords()
    expect(records).toHaveLength(1)
    expect(records![0]).toMatchObject({
      company: '示例 科技',
      jobTitle: '前端工程师',
      greeting: '您好，我有5年React经验',
      skillId: 'greeting-finance',
      callLogIds: ['l1', 'l2'],
    })
  })

  it('岗位去除多余空格，招呼语保留换行', async () => {
    const user = userEvent.setup()
    render(
      <RecordDialog
        initialGreeting={'您好，\n我有5年React经验'}
        callLogIds={[]}
        skillId="greeting-default"
        onClose={() => {}}
        onSaved={() => {}}
      />,
    )

    await user.type(screen.getByLabelText('公司名称'), '示例科技')
    await user.type(screen.getByLabelText('岗位（可选）'), ' 前端  工程师 ')
    await user.click(screen.getByRole('button', { name: '保存记录' }))

    const records = await storage.getRecords()
    expect(records![0]).toMatchObject({
      company: '示例科技',
      jobTitle: '前端 工程师',
      greeting: '您好，\n我有5年React经验',
    })
  })

  it('打招呼语为空时提示', async () => {
    const user = userEvent.setup()
    render(<RecordDialog initialGreeting="" callLogIds={[]} skillId="greeting-default" onClose={() => {}} onSaved={() => {}} />)

    await user.type(screen.getByLabelText('公司名称'), '示例科技')
    await user.click(screen.getByRole('button', { name: '保存记录' }))

    expect(await screen.findByText('请填写打招呼语')).toBeInTheDocument()
  })
})