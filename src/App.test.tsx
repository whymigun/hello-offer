import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { SKILLS } from './skills'
import { countChars } from './utils/countChars'

const LONG_RESUME =
  '2019年至今，在某科技公司担任前端工程师，负责企业中台系统开发，主导组件库建设与性能优化，服务千万级用户。熟悉 React、TypeScript，有带教与跨团队协作经验。'

const SAMPLE_JD = '负责中台前端开发，要求 3 年以上 React 经验，有组件库建设经验优先。'

const POINTS_CONTENT = JSON.stringify([
  { title: '5年React前端经验', content: '2019-2024 某科技公司，负责中台前端开发' },
  { title: '千万级用户项目', content: '主导中台重构，覆盖 1200 万日活用户' },
  { title: '组件库从零建设', content: '自研 40+ 组件，团队 6 个项目复用' },
  { title: '带教与跨团队协作', content: '带领 4 人小组，建立代码评审规范' },
])

const GREETING_SHORT = '您好，我5年React经验主导过千万级中台，与岗位要求匹配，方便聊聊吗？'
const GREETING_LONG =
  '您好！看到贵司在招聘前端工程师，我拥有5年React开发经验，主导过千万级用户的中台项目，熟悉组件库建设，与岗位要求高度匹配，希望能进一步沟通！'
const GREETING_SHORT_2 = '您好！我有5年React与组件库经验，和岗位需求契合，期待与您聊聊。'

interface FakeReply {
  status?: number
  content?: string
  error?: Error
}

function stubFetch(replies: FakeReply[]) {
  const queue = [...replies]
  const fetchMock = vi.fn(async () => {
    const reply = queue.shift()
    if (!reply) throw new Error('fetch 调用次数超出预期')
    if (reply.error) throw reply.error
    const status = reply.status ?? 200
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({ choices: [{ message: { content: reply.content } }] }),
    } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function stubExtraction() {
  return stubFetch([{ content: POINTS_CONTENT }])
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openWidget(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: '求职打招呼' }))
}

// jsdom 没有 PointerEvent，fireEvent.pointerDown 会丢失坐标，这里手动构造事件
function dragBy(target: Element, from: { x: number; y: number }, to: { x: number; y: number }) {
  const fire = (type: string, x: number, y: number) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, { clientX: x, clientY: y, button: 0 })
    fireEvent(target, event)
  }
  fire('pointerdown', from.x, from.y)
  fire('pointermove', to.x, to.y)
  fire('pointerup', to.x, to.y)
}

async function fillConfig(user: UserEvent) {
  await openWidget(user)
  await screen.findByText('欢迎使用「哈喽offer~」')
  await user.click(screen.getByRole('button', { name: '模型配置' }))
  await user.type(await screen.findByLabelText('接口地址'), 'https://api.example.com/v1')
  await user.type(screen.getByLabelText('模型名'), 'demo-model')
  await user.type(screen.getByLabelText('API Key'), 'sk-test')
  await user.click(screen.getByRole('button', { name: '保存配置' }))
}

async function completeOnboarding(user: UserEvent) {
  await fillConfig(user)
  await user.click(await screen.findByRole('button', { name: /^导入简历/ }))
  await user.type(await screen.findByLabelText('简历文本'), LONG_RESUME)
  await user.click(screen.getByRole('button', { name: '提取竞争点' }))
  await screen.findByRole('button', { name: /^核心竞争点/ })
}

describe('悬浮入口', () => {
  it('默认只显示「求职打招呼」图标，点击展开小窗口，可收起回到图标', async () => {
    const user = userEvent.setup()
    render(<App />)

    const launcher = await screen.findByRole('button', { name: '求职打招呼' })
    expect(screen.queryByText('欢迎使用「哈喽offer~」')).not.toBeInTheDocument()

    await user.click(launcher)
    expect(await screen.findByText('欢迎使用「哈喽offer~」')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '求职打招呼' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '收起' }))
    expect(screen.queryByText('欢迎使用「哈喽offer~」')).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '求职打招呼' })).toBeInTheDocument()
  })

  it('图标与窗口均可拖动：拖动不误触展开，图标位置可记忆', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)

    const launcher = await screen.findByRole('button', { name: '求职打招呼' })
    const initialLeft = launcher.style.left

    dragBy(launcher, { x: 960, y: 420 }, { x: 900, y: 380 })

    expect(launcher.style.left).not.toBe(initialLeft)
    const draggedLeft = launcher.style.left
    const draggedTop = launcher.style.top
    expect(screen.queryByText('欢迎使用「哈喽offer~」')).not.toBeInTheDocument()

    // 点击（无位移）才展开窗口
    await user.click(launcher)
    await screen.findByText('欢迎使用「哈喽offer~」')

    // 拖动窗口顶部拖动条
    const strip = screen.getByTitle('拖动移动窗口')
    const windowEl = strip.parentElement as HTMLElement
    const windowLeft = windowEl.style.left
    dragBy(strip, { x: 700, y: 100 }, { x: 620, y: 80 })
    expect(windowEl.style.left).not.toBe(windowLeft)

    // 重新挂载后图标位置被记住
    unmount()
    render(<App />)
    const launcherAgain = await screen.findByRole('button', { name: '求职打招呼' })
    await waitFor(() => expect(launcherAgain.style.left).toBe(draggedLeft))
    expect(launcherAgain.style.top).toBe(draggedTop)
  })
})

describe('App 主流程', () => {
  it('首次进入：配置后直接进入主界面，未导入简历时展示导入入口', async () => {
    const user = userEvent.setup()
    render(<App />)
    await fillConfig(user)

    expect(await screen.findByRole('button', { name: /^导入简历/ })).toBeInTheDocument()
    expect(screen.getByText('哈喽offer~')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成打招呼语' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /^导入简历/ }))
    expect(await screen.findByLabelText('简历文本')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '上传 PDF / Word 简历' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '提取竞争点' })).toBeInTheDocument()
  })

  it('首启配置主模型必填，识图与联网查询可留空，并提示 qwen3.8-flash 三能力全覆盖', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openWidget(user)
    await user.click(await screen.findByRole('button', { name: '模型配置' }))
    await screen.findByLabelText('接口地址')
    expect(screen.getByLabelText('识图接口地址')).toBeInTheDocument()
    expect(screen.getByLabelText('联网查询接口地址')).toBeInTheDocument()
    expect(screen.queryByLabelText('博查 API Key')).not.toBeInTheDocument()
    expect(screen.getAllByText(/qwen3\.8-flash/).length).toBeGreaterThan(0)

    await user.type(screen.getByLabelText('接口地址'), 'https://api.example.com/v1')
    await user.type(screen.getByLabelText('模型名'), 'demo-model')
    await user.type(screen.getByLabelText('API Key'), 'sk-test')
    await user.click(screen.getByRole('button', { name: '保存配置' }))

    expect(await screen.findByRole('button', { name: /^导入简历/ })).toBeInTheDocument()
    expect(localStorage.getItem('searchConfig')).toBeNull()
    expect(localStorage.getItem('visionConfig')).toBeNull()
    expect(localStorage.getItem('searchModelConfig')).toBeNull()
  })

  it('首启配置可直接填写识图与联网查询模型并保存', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openWidget(user)
    await user.click(await screen.findByRole('button', { name: '模型配置' }))

    await user.type(await screen.findByLabelText('接口地址'), 'https://api.example.com/v1')
    await user.type(screen.getByLabelText('模型名'), 'demo-model')
    await user.type(screen.getByLabelText('API Key'), 'sk-test')
    await user.type(screen.getByLabelText('识图模型名'), 'vision-model')
    await user.type(screen.getByLabelText('联网查询模型名'), 'search-model')
    await user.click(screen.getByRole('button', { name: '保存配置' }))

    expect(await screen.findByRole('button', { name: /^导入简历/ })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('visionConfig')!)).toEqual({ model: 'vision-model' })
    expect(JSON.parse(localStorage.getItem('searchModelConfig')!)).toEqual({ model: 'search-model' })
  })

  it('简历过短时给出错误提示，且不发起模型请求', async () => {
    const fetchMock = stubExtraction()
    const user = userEvent.setup()
    render(<App />)
    await fillConfig(user)
    await user.click(await screen.findByRole('button', { name: /^导入简历/ }))
    await user.type(await screen.findByLabelText('简历文本'), '太短了')
    await user.click(screen.getByRole('button', { name: '提取竞争点' }))
    expect(await screen.findByText(/简历内容过少/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('完整流程：提取 → 编辑竞争点 → 生成 → 复制 → 换一个 → 超字兜底 → 勾选门控', async () => {
    const fetchMock = stubFetch([
      { content: POINTS_CONTENT },
      { content: GREETING_LONG },
      { content: GREETING_SHORT },
      { content: GREETING_SHORT_2 },
      { content: GREETING_LONG },
      { content: GREETING_LONG + '再补一句' },
    ])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    // 打开竞争点管理弹窗，行内编辑标题
    await user.click(screen.getByRole('button', { name: /^核心竞争点/ }))
    await user.click(screen.getByText('5年React前端经验'))
    const editor = screen.getByLabelText('竞争点标题')
    await user.clear(editor)
    await user.type(editor, '8年React与Node经验{Enter}')
    expect(await screen.findByText('8年React与Node经验')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '关闭核心竞争点' }))

    // JD 为空时生成按钮置灰
    const generateBtn = screen.getByRole('button', { name: '生成打招呼语' })
    expect(generateBtn).toBeDisabled()

    await user.type(screen.getByLabelText('招聘信息（JD）'), SAMPLE_JD)
    expect(generateBtn).toBeEnabled()
    await user.click(generateBtn)

    // 首轮超字 → 自动重试一次 → 达标展示
    expect(await screen.findByText(GREETING_SHORT)).toBeInTheDocument()
    expect(screen.queryByText(GREETING_LONG)).not.toBeInTheDocument()
    expect(screen.getByText(`${countChars(GREETING_SHORT)}/50`)).toBeInTheDocument()

    // 复制（userEvent.setup 自带剪贴板 stub，通过 readText 断言）
    await user.click(screen.getByRole('button', { name: '复制' }))
    expect(await navigator.clipboard.readText()).toBe(GREETING_SHORT)
    expect(await screen.findByText('已复制')).toBeInTheDocument()

    // 换一个：保留输入，重新生成
    await user.click(screen.getByRole('button', { name: '换一个' }))
    expect(await screen.findByText(GREETING_SHORT_2)).toBeInTheDocument()
    expect(screen.getByText(`${countChars(GREETING_SHORT_2)}/50`)).toBeInTheDocument()

    // 换一个：重试后仍超字，标红兜底
    await user.click(screen.getByRole('button', { name: '换一个' }))
    const overText = GREETING_LONG + '再补一句'
    expect(await screen.findByText(overText)).toBeInTheDocument()
    expect(screen.getByText(`${countChars(overText)}/50`)).toBeInTheDocument()
    expect(screen.getByText('超出 50 字，可手动修改或换一个')).toBeInTheDocument()

    // 请求顺序：1 次提取 + 5 次生成（含两次超字重试）
    expect(fetchMock).toHaveBeenCalledTimes(6)

    // 全部取消勾选 → 生成按钮置灰
    await user.click(screen.getByRole('button', { name: /^核心竞争点/ }))
    for (const checkbox of screen.getAllByRole('checkbox')) {
      await user.click(checkbox)
    }
    await user.click(screen.getByRole('button', { name: '关闭核心竞争点' }))
    expect(generateBtn).toBeDisabled()
  })

  it('放宽字数上限后，72 字招呼语首轮即通过且徽章按新上限显示', async () => {
    const fetchMock = stubFetch([{ content: POINTS_CONTENT }, { content: GREETING_LONG }])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.clear(screen.getByLabelText('打招呼语字数上限'))
    await user.type(screen.getByLabelText('打招呼语字数上限'), '120')
    await user.type(screen.getByLabelText('招聘信息（JD）'), SAMPLE_JD)
    await user.click(screen.getByRole('button', { name: '生成打招呼语' }))

    expect(await screen.findByText(`${countChars(GREETING_LONG)}/120`)).toBeInTheDocument()
    expect(screen.queryByText(/超出/)).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('greetingPrefs') ?? 'null')).toEqual({ maxChars: 120 }),
    )
  })

  it('收紧字数上限后，超字兜底提示跟随自定义值', async () => {
    stubFetch([
      { content: POINTS_CONTENT },
      { content: GREETING_LONG },
      { content: GREETING_LONG + '再补一句' },
    ])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.clear(screen.getByLabelText('打招呼语字数上限'))
    await user.type(screen.getByLabelText('打招呼语字数上限'), '30')
    await user.type(screen.getByLabelText('招聘信息（JD）'), SAMPLE_JD)
    await user.click(screen.getByRole('button', { name: '生成打招呼语' }))

    expect(await screen.findByText('超出 30 字，可手动修改或换一个')).toBeInTheDocument()
  })

  it('字数上限超过 200 时钳到 200，重新打开后仍记住', async () => {
    stubFetch([{ content: POINTS_CONTENT }])
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await completeOnboarding(user)

    const maxInput = screen.getByLabelText('打招呼语字数上限')
    await user.clear(maxInput)
    await user.type(maxInput, '500')
    await user.tab()

    await waitFor(() => expect(maxInput).toHaveValue(200))
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('greetingPrefs') ?? 'null')).toEqual({ maxChars: 200 }),
    )

    await user.click(screen.getByRole('button', { name: '收起' }))
    unmount()
    render(<App />)
    await openWidget(user)
    expect(await screen.findByLabelText('打招呼语字数上限')).toHaveValue(200)
  })

  it('输入超过 200 的数值后立即回到 200，不依赖失焦', async () => {
    stubFetch([{ content: POINTS_CONTENT }])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    const maxInput = screen.getByLabelText('打招呼语字数上限')
    await user.clear(maxInput)
    await user.type(maxInput, '500')

    expect(maxInput).toHaveValue(200)
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('greetingPrefs') ?? 'null')).toEqual({ maxChars: 200 }),
    )
  })

  it('请求失败时展示错误横幅，重试后成功', async () => {
    stubFetch([{ content: POINTS_CONTENT }, { status: 500 }, { content: GREETING_SHORT }])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.type(screen.getByLabelText('招聘信息（JD）'), SAMPLE_JD)
    await user.click(screen.getByRole('button', { name: '生成打招呼语' }))

    expect(await screen.findByText(/模型接口返回错误（HTTP 500）/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText(GREETING_SHORT)).toBeInTheDocument()
  })

  it('手动添加竞争点：弹出表单填写标题与内容，内容可再编辑', async () => {
    stubExtraction()
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.click(screen.getByRole('button', { name: /^核心竞争点/ }))
    await user.click(screen.getByRole('button', { name: '添加核心竞争点' }))

    // 空标题提交给出提示
    await user.click(screen.getByRole('button', { name: '添加' }))
    expect(await screen.findByText('请填写标题')).toBeInTheDocument()

    await user.type(screen.getByLabelText('新增竞争点标题'), '千万级项目重构')
    await user.type(screen.getByLabelText('新增竞争点内容'), '主导千万级用户重构，覆盖 12000 日活用户')
    await user.click(screen.getByRole('button', { name: '添加' }))

    expect(await screen.findByText('千万级项目重构')).toBeInTheDocument()
    expect(screen.getByText('主导千万级用户重构，覆盖 12000 日活用户')).toBeInTheDocument()
    expect(screen.getByText('已选 5/5 条 · 至少勾选 1 条才能生成')).toBeInTheDocument()

    // 点击内容进入编辑
    await user.click(screen.getByText('主导千万级用户重构，覆盖 12000 日活用户'))
    const contentInput = screen.getByLabelText('竞争点内容')
    await user.clear(contentInput)
    await user.type(contentInput, '主导千万级用户重构，日活 12000{Enter}')
    expect(await screen.findByText('主导千万级用户重构，日活 12000')).toBeInTheDocument()
  })

  it('「简历提取处」重新提取会覆盖竞争点', async () => {
    stubFetch([
      { content: POINTS_CONTENT },
      { content: JSON.stringify([{ title: '重新提取的竞争点', content: '新内容' }]) },
    ])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.click(screen.getByRole('button', { name: /^核心竞争点/ }))
    await user.click(screen.getByRole('button', { name: '简历提取处' }))
    await user.click(await screen.findByRole('button', { name: '重新提取' }))

    expect(await screen.findByText('重新提取的竞争点')).toBeInTheDocument()
    expect(screen.queryByText('5年React前端经验')).not.toBeInTheDocument()
    expect(screen.getByText('已选 1/1 条 · 至少勾选 1 条才能生成')).toBeInTheDocument()
  })

  it('生成Skill模板：默认技能使用中，可查看内容', async () => {
    stubExtraction()
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.click(screen.getByRole('button', { name: '生成Skill模板' }))
    expect(await screen.findByRole('heading', { name: '生成Skill模板' })).toBeInTheDocument()
    expect(screen.getByText('默认 · 求职打招呼')).toBeInTheDocument()
    expect(screen.getByText('使用中')).toBeInTheDocument()
    expect(screen.getAllByText('内置 · 不可修改').length).toBeGreaterThan(0)
    expect(screen.queryByText(/后续版本/)).not.toBeInTheDocument()

    const defaultCard = screen.getByText('默认 · 求职打招呼').closest('li') as HTMLElement
    await user.click(within(defaultCard).getByRole('button', { name: '查看技能内容' }))
    expect(screen.getByText(/角色：你是求职者的沟通助理/)).toBeInTheDocument()
    await user.click(within(defaultCard).getByRole('button', { name: '收起技能内容' }))
    expect(screen.queryByText(/角色：你是求职者的沟通助理/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '关闭生成Skill模板' }))
    expect(screen.queryByRole('heading', { name: '生成Skill模板' })).not.toBeInTheDocument()
  })

  it('行业技能可选用，选择持久化且参与生成', async () => {
    const fetchMock = stubFetch([{ content: POINTS_CONTENT }, { content: GREETING_SHORT }])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.click(screen.getByRole('button', { name: '生成Skill模板' }))
    const card = screen.getByText('金融行业').closest('li') as HTMLElement
    await user.click(within(card).getByRole('button', { name: '选用此技能' }))
    expect(JSON.parse(localStorage.getItem('selectedSkillId') ?? 'null')).toBe('greeting-finance')
    await user.click(screen.getByRole('button', { name: '关闭生成Skill模板' }))

    await user.type(screen.getByLabelText('招聘信息（JD）'), SAMPLE_JD)
    await user.click(screen.getByRole('button', { name: '生成打招呼语' }))
    await screen.findByText(GREETING_SHORT)

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][]
    const [, generateInit] = calls.at(-1) as [string, RequestInit]
    const body = JSON.parse(generateInit.body as string)
    expect(body.messages[0].content).toBe(SKILLS.find((skill) => skill.id === 'greeting-finance')!.instructions)
  })

  it('生成后可记为投递，记录含招呼语与本次调用日志', async () => {
    stubFetch([{ content: POINTS_CONTENT }, { content: GREETING_SHORT }])
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.type(screen.getByLabelText('招聘信息（JD）'), SAMPLE_JD)
    await user.click(screen.getByRole('button', { name: '生成打招呼语' }))
    await screen.findByText(GREETING_SHORT)

    await user.click(screen.getByRole('button', { name: '记为投递' }))
    expect(await screen.findByRole('heading', { name: '记为投递' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('公司名称'), '示例科技有限公司')
    await user.click(screen.getByRole('button', { name: '保存记录' }))

    await waitFor(() => {
      const records = JSON.parse(localStorage.getItem('records') ?? '[]')
      expect(records).toHaveLength(1)
      expect(records[0]).toMatchObject({
        company: '示例科技有限公司',
        greeting: GREETING_SHORT,
        skillId: 'greeting-default',
      })
      expect(records[0].callLogIds).toHaveLength(1)
    })
    expect(await screen.findByRole('button', { name: '已记录' })).toBeInTheDocument()
  })

  it('模型配置可分别保存与清除识图、联网查询模型', async () => {
    stubExtraction()
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.click(screen.getByRole('button', { name: '模型配置' }))
    await user.type(await screen.findByLabelText('识图模型名'), 'qwen-vl-max')
    await user.type(screen.getByLabelText('联网查询模型名'), 'deepseek-flash')
    expect(screen.getByText(/单个模型即可同时覆盖/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '保存配置' }))

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('visionConfig') ?? 'null')).toEqual({ model: 'qwen-vl-max' })
      expect(JSON.parse(localStorage.getItem('searchModelConfig') ?? 'null')).toEqual({ model: 'deepseek-flash' })
    })
    expect(localStorage.getItem('searchConfig')).toBeNull()

    await user.click(screen.getByRole('button', { name: '模型配置' }))
    expect(await screen.findByLabelText('识图模型名')).toHaveValue('qwen-vl-max')
    await user.clear(screen.getByLabelText('识图模型名'))
    await user.clear(screen.getByLabelText('联网查询模型名'))
    await user.click(screen.getByRole('button', { name: '保存配置' }))

    await waitFor(() => {
      expect(localStorage.getItem('visionConfig')).toBeNull()
      expect(localStorage.getItem('searchModelConfig')).toBeNull()
    })
  })

  it('头部可打开投递记录弹窗', async () => {
    stubExtraction()
    const user = userEvent.setup()
    render(<App />)
    await completeOnboarding(user)

    await user.click(screen.getByRole('button', { name: '投递记录' }))
    expect(await screen.findByRole('heading', { name: '投递记录' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '关闭投递记录' }))
    expect(screen.queryByRole('heading', { name: '投递记录' })).not.toBeInTheDocument()
  })
})