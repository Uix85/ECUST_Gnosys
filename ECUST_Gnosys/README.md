# ECUST Gnosys

一个本地运行的 EPUB/TXT 阅读工作台。目录、全文搜索、书签、四层 Markdown 笔记、Agent 对话和原文引用共用书内坐标；对话支持多层 `@章节` 补全、划线引用和流式 Markdown 渲染。页码/段落坐标由入库时建好的**定位表**（`book_nodes` / `book_paragraphs`）统一供给。书籍与阅读记录保存在本机，网页服务默认监听 `127.0.0.1:8123`。

## 快速开始

需要 Python 3.10+ 和 [uv](https://docs.astral.sh/uv/)。在项目根目录运行：

```bash
uv sync
uv run dev.py
```

`dev.py` 会把 Agent 与 Server 作为两个独立进程启动。打开 <http://127.0.0.1:8123/>；端口被占用时会报错，不会结束其他程序。接口路径、错误格式和事件流见 [API v1 约定](docs/api-v1.md)，Server 的 OpenAPI 文档在 <http://127.0.0.1:8123/docs>。可以在书库页面上传 EPUB/TXT，也可以从命令行导入 EPUB：

```bash
uv run backend/reader/import_epub.py "/path/to/book.epub"
```

### Electron 开发与 Windows 桌面版

开发需要 Node.js 22.12+。在第一个终端以开发 UI 模式启动 Agent 和 Server：

```powershell
$env:GNOSYS_UI_DEV='1'
uv run dev.py
```

另开终端启动 Vite，再启动 Electron：

```powershell
npm --prefix frontend ci
npm --prefix frontend run dev
npm --prefix desktop ci
npm --prefix desktop start
```

Electron 窗口加载 FastAPI 的书库页面，Vue 代码通过 Vite 热更新，业务请求和事件流继续走 FastAPI。浏览器仍可直接访问 `8123`。旧版源码保存在 Git 标签 `frontend-rework-baseline`。

构建 Windows x64 独立安装包（需要可访问 Electron Builder 的 Windows NSIS 工具下载源）：

```powershell
uv sync --group desktop-build
uv run python tools/desktop/build_desktop_runtime.py
```

安装版 Electron 会启动随应用交付的 Agent 和 Server，并把数据放在 Windows 用户数据目录。首次启动可选择旧项目的 `database` 文件夹导入数据，原目录不会被修改。

如果当前网络无法访问 NSIS 工具下载源，可改为构建无需安装的 Windows x64 便携版 ZIP：

```powershell
uv run python tools/desktop/build_desktop_runtime.py --portable
```

桌面调试与发行产物统一写入 `debug/desktop/`：便携版压缩包为 `debug/desktop/Gnosys-win32-x64-portable.zip`，解压后的可运行程序为 `debug/desktop/Gnosys-portable/Gnosys.exe`；NSIS 安装包输出到 `debug/desktop/installers/`。这些均为生成文件，不纳入 Git。首次启动可选择复制旧 `database` 数据；便携版和安装版都不要求目标电脑安装 Python 或 uv。桌面打包脚本位于 `tools/desktop/`，桌面源码与 Electron 配置位于 `desktop/`。

## 工程目录

- `frontend/`：Vue 前端源码、静态资源和前端测试。
- `backend/`：FastAPI Server、数据访问及 Server 内的 Agent 编排实现（`backend/server_agent/`）。
- `agent/`：独立 Agent 进程及其运行时；由项目开发入口与 Server 分进程启动。
- `desktop/`：Electron 桌面客户端壳、构建配置和桌面端测试；加载前端并启动随包交付的 Server/Agent 运行时。
- `tools/`：开发、自检、数据维护脚本；桌面构建脚本集中于 `tools/desktop/`。
- `tests/`：自动化测试；`docs/acceptance/`：验收记录与保留的 QA 证据。
- `database/`：本地书籍和运行数据，不提交个人数据库；`build/`、`debug/desktop/`：可再生构建中间文件和桌面发行输出。
- `tmp/`：仅用于短期运行数据；需长期保留的脚本、截图或验收记录移至 `tests/` 或 `docs/acceptance/`。临时测试数据可随时重建。

导入的书籍保存在 database/books/<书名>_data/，每本书的数据位于该目录的 book.db。导入时会从正文的
`<h1>`-`<h6>` 抽出章节层级写入 `chapters.heading_json`；txt 源没有标题标签，由
`agent/tools/context.py` 的文本行模式兜底推断。

入库后建议建一次定位表（章 → 标题区 → 段，见 [定位系统设计](docs/定位系统_设计_v1.md)）：

```bash
uv run python tools/platform/build_locator.py --book <书名>_data --apply
uv run python tools/platform/check_locator.py     # 与现解逐字一致 / 幂等 / 标题质量
```

定位表是 L2 章节层、L3 语义层、L4 概念层的共同地基；没建定位的老书会自动回退到渲染管线现解，不会报错。

### 离线验收

集成测试使用确定性离线模型，通过真实 Agents SDK 执行工具和流式调用；测试书库创建在临时目录中，不会打开 database/books/ 中的个人书籍。无需 API 密钥：

```bash
uv run python tests/test_workspace.py
uv run python tests/test_agent_service.py
```

测试覆盖迁移备份及回滚、EPUB/TXT 导入、坐标与指纹、笔记冲突、四层 Agent、完整上下文覆盖、复核/修订/待核稿、取消/失败/重试、会话历史和恢复。浏览器端到端测试也只用临时书库：

```bash
uv run python tests/browser_server.py
```

另开终端并连接 Ego Browser 后运行：

```bash
ego-browser nodejs < tests/browser_e2e.mjs
```

浏览器脚本默认把当次报告和截图写到 `/tmp`。旧版留存截图见 [docs/acceptance](docs/acceptance/)，旧版逐项结果见 [验收记录](docs/implementation_acceptance.md)。

复跑新版页面时，先执行 `npm --prefix frontend run build`，然后启动测试 Server 并运行浏览器脚本。浏览器脚本使用本地确定性模型替身。新版验收覆盖 390/1024/1440 像素视口，以及阅读、笔记、Chat、Agent 任务和书库等操作。见 [前端重做验收报告](docs/前端重做验收报告.md)。

原有无模型自检仍可单独运行：

```bash
uv run python backend/server_agent/tools/context.py       # L3 结构层纯函数自检
uv run python backend/server_agent/runtime/config.py      # 设置页的校验/落盘/密钥脱敏自检
uv run python backend/server_agent/layers/l4_selection.py # L4 划词拦截自检
uv run python backend/reader/locator.py           # 定位层纯函数自检（标题树与段落归属）
uv run python tests/test_chapter_layer.py         # L2 章节层单测（validator / 渲染 / 定位树）
uv run python tools/structure/check_outline.py    # L3 层级识别与窗口统计
uv run python tools/platform/check_locator.py     # 定位层自检（与现解逐字一致、幂等、标题质量）
uv run python tools/structure/check_chapter_flow.py   # L2 章节层无模型自检（材料→校验→渲染→TaskSpec）
uv run python tools/concept/check_concept_flow.py # L4 概念层端到端（拦截→材料→工具→校验→TaskSpec）
uv run python tools/semantic/check_semantic_para.py   # 语义层数据对账（分句口径）
uv run python tools/platform/check_chapter_units.py   # 章单位对齐自检
uv run python tools/concept/build_term_index.py       # L0 术语提名与索引落库
```

定位层与章节层需要一个真模型（或用 `--model` 指定）：

```bash
uv run python tools/platform/build_locator.py --apply        # 建/重建定位表（章→标题区→段）
uv run python tools/structure/run_chapter_layer.py --book <书> --chapter 2            # 只看产出
uv run python tools/structure/run_chapter_layer.py --book <书> --chapter 2 --apply    # 写库（先导出旧稿）
```

## AI 配置

阅读器本身可以先启动；使用 Agent 前，需要配置兼容 OpenAI Chat Completions 工具调用的模型服务。打开 http://127.0.0.1:8123/settings（书库与阅读页右上角也有「设置」），填写服务地址、模型名和 API 密钥后保存，数据写入 database/settings.db，下一次 Agent 调用即生效，无需重启。API 密钥只写入本机数据库文件，该文件权限设为当前用户可读写。

Agent 设置只从 `database/settings.db` 读取和保存。未单独配置的选项使用内置默认值；修改设置后下一次 Agent 调用立即生效，无需重启。

下面列出可配置选项：

| 设置项 | 用途 |
| --- | --- |
| `AGENT_API_BASE_URL` | OpenAI-compatible Chat Completions 服务地址 |
| `AGENT_MODEL` | 使用的模型名称 |
| `AGENT_REQUEST_TIMEOUT` | 单次请求超时秒数 |
| `AGENT_MAX_REQUESTS` | 单个 Agent 任务的模型请求上限 |
| `AGENT_MAX_TOOL_CALLS` | 单个 Agent 任务的工具调用上限 |
| `AGENT_RUN_TIMEOUT` | 单个 Agent 任务的最长运行秒数 |
| `AGENT_MAX_RETRIES` | 请求失败后的重试次数 |
| `AGENT_MAX_PARALLEL` | 同时运行的段落任务数 |
| `AGENT_SESSION_ID` | 可选的 `x-opencode-session` 请求头 |

## Agent 执行流程

Server 侧的任务调度在 `backend/server_agent/runs/loop.py`；`runs/layer.py` 提供长任务共用的执行上下文与复核发布流程；`runs/records.py` 管理任务、候选稿和事件的数据库读写与重启恢复。层任务在 `backend/server_agent/layers/` 定义，书籍访问与上下文工具在 `backend/server_agent/tools/`。Server 侧的 Agent API 与聊天 HTTP/SSE 路由分别在 `backend/server_agent/api.py` 和 `chat.py`。独立 Agent 进程通过 `agent/service.py` 执行模型请求。

复核通过的解释会发布到正文旁；未通过的结果会保存在待核稿中，供读者审阅和采纳。任务状态和进度事件也保存在对应书籍的数据库里。

### 分层与当前接线状态

| 层 | 模块 | 状态 |
| --- | --- | --- |
| 定位层（地基） | `reader/locator.py`，入口 `tools/platform/build_locator.py` | 入库产物：`book_nodes` 标题树 + `book_paragraphs` 段落真相；`logical_paragraphs`／`locate()` 优先读表，老书回退现解 |
| L1 全书层 | `backend/server_agent/layers/l1_book.py` + `backend/server_agent/runs/layer.py` | 按段落分块覆盖全书，再归纳章节关系；保存覆盖进度和证据 |
| L2 章节层 | `backend/server_agent/layers/l2_chapter.py`，入口 `tools/structure/run_chapter_layer.py` | 沿定位树的节点逐个判断（作用/重点/论证/去向），结构化 `blocks_json` 落库并渲染 Markdown；未过线不入库 |
| L2 章节摘要接口 | `backend/server_agent/layers/l2_chapter.py` + `backend/server_agent/layers/l1_book.py` | Server 侧 Agent API 保留章级总纲、论证区块、关键转折和承接关系的旧摘要流程 |
| L3 语义层（段落解释） | `backend/server_agent/layers/l3_paragraph.py` + `backend/server_agent/tools/reading.py` + `backend/server_agent/runs/records.py` | 阅读页可触发段落、详细及逐句解释；使用章节结构和自适应上下文 |
| L0 术语索引（录入期提名） | `backend/server_agent/layers/l0_index.py`，入口 `tools/concept/build_term_index.py` | 零模型统计，手动跑 |
| L4 概念层（划词 → 意义地图/定位） | `backend/server_agent/layers/l4_selection.py` + `backend/server_agent/tools/concept.py` + `backend/server_agent/layers/l4_concept.py` | 阅读页可触发；保存术语地图、位置解释及带指纹的原文证据 |
| Agent 对话 | `backend/server_agent/chat.py` + `backend/server_agent/tools/reading.py` | 按书持久化；支持划线、多层级 `@章节`、取消/重试、来源跳转和 Markdown 导出 |

概念层的判定标准写在任务提示（`backend/server_agent/layers/l4_concept.py`）里，`backend/server_agent/skills/concept-*/SKILL.md` 只讲工具用法 —— 按需加载的技能不参与判定。

## 目录结构

`agent/` 是独立模型执行服务，包含 HTTP 服务、执行协议和 SDK 运行循环。`backend/server_agent/` 属于 Server，负责 Agent API、任务编排、书籍数据访问、复核和持久化；模型执行通过 HTTP 请求交给 Agent 服务。

```text
dev.py                            分别启动 Agent 与 Server
agent_service.py                  Agent 服务进程入口（8124）
server.py                         Server 进程入口（8123）
agent/                            独立 Agent 包
  service.py                      模型执行 HTTP 服务
  protocol.py                     Server 与 Agent 的执行协议
  runtime/                        SDK 执行循环与共享任务规格
backend/
  api/server.py                   FastAPI 应用、网页路由和服务装配
  api/port_cleanup.py             启动前检测端口占用；占用时安全报错、不结束其他进程
  server_agent/                    Server 侧 Agent API、调度、工具和书籍数据协调
  reader/                         EPUB 导入、阅读服务、章节处理和数据模型
    locator.py                    定位层：章→标题区→段的唯一真相（book_nodes / book_paragraphs）
  db/schema.py                    SQLite 表结构和连接管理
tools/                            开发期自检脚本（零模型，随时可跑）
  agent/check_agent_endpoint.py   端点与 tool calling 连通性
  concept/build_term_index.py     L0 术语提名与索引落库
  concept/check_concept_flow.py   L4 概念层无模型端到端验证
  concept/clean_concept_placeholder.py  清理占位污染词条
  platform/check_chapter_units.py 章单位对齐自检
  platform/build_locator.py      定位表构建（--apply 写入）
  platform/check_locator.py      定位层自检（逐字一致 / 幂等 / 标题质量）
  platform/rebuild_chapter_paragraphs.py 章单位对齐（--apply 写入）
  platform/backfill_heading_levels.py    补齐 chapters.heading_json
  semantic/check_semantic_para.py 语义层数据对账
  semantic/run_batch.py           真模型批量跑（自动备份还原 book.db）
  structure/check_outline.py      L3 结构层自检
  structure/check_chapter_flow.py L2 章节层无模型自检
  structure/run_chapter_layer.py L2 真模型跑一章（--apply 写库）
frontend/
  templates/                      阅读器网页模板
  static/                          浏览器静态资源
database/                           应用数据
  books/                           本地导入的书籍及其数据库
  settings.db                      Agent 模型设置与密钥
docs/                              项目规范、研究材料和章节文档
  reading_semantics.md            术语规范（译名卡 / 前提追溯库，供 read_glossary）
  定位系统_设计_v1.md             定位层设计（四层的地基：一条主坐标 + 一份结构事实）
  章节层_设计_v1.md               L2 章节层设计（材料/判定标准/合格线/验收）
  概念层_设计_v1.md               L4 概念层设计与实施现状
```

`backend/server.py` 是兼容启动入口；日常启动使用项目根目录的 `server.py`。

## 许可证

[MIT](LICENSE)
