<p align="center">
  <img src="design/icons/icon-full.svg" alt="哈喽offer~" width="96" height="96" />
</p>

<h1 align="center">哈喽offer~</h1>

<p align="center">在招聘页面里，生成第一句不油腻的打招呼语。</p>

---

哈喽offer~ 是一个 Chrome / Edge Manifest V3 扩展。点击工具栏图标后，它会在当前招聘页面注入一个小悬浮窗，结合你的简历核心竞争点与目标岗位 JD，生成 50 字以内的第一句打招呼语。

模型配置、简历、投递记录都只保存在本机，不经过任何自建服务器。

## 功能特性

- **按需注入的悬浮窗**：点击扩展图标才注入页面，不常驻、不打扰；窗口可拖动，收起后变成一个小图标。
- **简历导入与竞争点提取**：支持上传 PDF / DOCX 或直接粘贴文本，自动提炼 3~5 条核心竞争点；可手动添加、编辑、删除和勾选。
- **JD 输入**：支持手动粘贴，也可在扩展环境下对当前页面截图框选，交给识图模型提取 JD 正文。
- **招呼语生成**：根据勾选的竞争点、JD 与所选行业 Skill 生成；默认 50 字上限，可调整（最高 200 字），超字会自动重试。
- **内置行业 Skill 模板**：默认、互联网 / 软件、金融、制造业、医疗健康、教育 6 套模板，选择结果会持久化。
- **多模型能力槽位**：主模型必填；识图模型与联网查询模型可单独配置，留空则继承主模型。
- **投递记录**：保存公司、岗位、招呼语与本次调用日志；支持修改公司名称并按新名称重新查询公司信息。
- **调用日志与公司信息查询**：记录每次调用的 tokens 与耗时；联网查询公司简介（300 字以内）并缓存到本地。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 扩展 | Chrome Manifest V3，`chrome.scripting` 按需注入 |
| UI | React 18 + TypeScript |
| 构建 | Vite 5 |
| 文档解析 | pdfjs-dist（PDF）、mammoth（DOCX） |
| 测试 | Vitest + Testing Library + jsdom |

## 环境要求

- Node.js >= 20
- npm >= 10
- Chrome / Edge >= 114（Manifest V3）
- 可访问你所配置的模型 API

## 快速开始

### 安装依赖并构建

```bash
npm install
npm run build
```

构建产物在 `dist/`。

### 加载扩展

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）；
2. 开启右上角的「开发者模式」；
3. 点击「加载已解压的扩展程序」，选择本项目的 `dist/` 目录；
4. 打开任意招聘页面，点击工具栏里的「哈喽offer~」图标。

> 安装或更新扩展后，如果当前页面已打开，请先刷新页面再使用截图识别。

### 本地 UI 预览

```bash
npm run dev
```

`npm run dev` 只用于预览界面：此时使用 `localStorage` 代替 `chrome.storage`，截图框选等扩展能力不可用。

## 模型配置

首次打开扩展会进入配置页，需要填写：

| 配置项 | 说明 |
| --- | --- |
| Base URL | OpenAI 兼容接口地址，例如 `https://api.example.com/v1`；也接受完整 `/chat/completions` 地址 |
| 模型 | 服务商提供的模型名 |
| API Key | 对应服务的密钥，仅保存在本机 |

识图与联网查询为可选槽位：

- **识图模型**：需要支持图片输入，用于截图提取 JD；
- **联网查询模型**：目前适配 DeepSeek（`deepseek-flash`）与通义百炼（`qwen3.8-flash`），用于查询公司公开信息。

配置、简历、竞争点、投递记录与调用日志保存在 `chrome.storage.local`。

## 测试

```bash
npm test
```

仅做类型检查：

```bash
npx tsc --noEmit
```

## 目录结构

```text
public/                 # manifest、background / content 脚本、扩展图标
src/
  components/          # 悬浮窗与各类弹窗 UI
  services/            # 模型请求、存储、简历解析、截图识别、公司信息查询
  utils/               # 能力配置、字数统计、PDF 行重组、文本清洗
  skills.ts            # 内置行业 Skill 模板
  types.ts             # 共享类型
design/icons/          # 图标设计源文件
dist/                  # 构建产物（不入库）
```

## 隐私说明

- 简历、JD、竞争点、投递记录与配置仅保存在本机扩展存储中；
- 生成招呼语时，所选竞争点与 JD 会发送给你配置的主模型；
- 使用截图识别时，截图会发送给你配置的识图模型；
- 查询公司信息时，公司名称会发送给你配置的联网查询模型；
- 本项目没有自建后端，不收集、不上传统计数据；
- API Key 以明文形式保存在扩展本地存储中（Chrome 不提供本地加密存储），请勿在共享设备上保存密钥。

## 使用限制

- 无法注入 `chrome://`、Chrome 应用商店等受限页面；
- 截图识别依赖 `activeTab` 权限，部分页面需要刷新后才能使用；
- 生成结果由大模型产出，请在使用前自行核对内容真实性。

## 许可证

本项目基于 [GNU General Public License v3.0](LICENSE) 发布。