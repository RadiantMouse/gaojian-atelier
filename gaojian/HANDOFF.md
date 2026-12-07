# 稿见（GAOJIAN）· 详细项目交接日志（HANDOFF）

> 本文档写给**下一位接手本项目的开发者或 AI 助手**。  
> 目标：读完即可安全继续迭代，完整掌握架构边界、历史决策与前任踩过的所有坑。  
> 主开发目录：`D:\work\paper-chat\` ｜ 发布同步副本：`D:\gaojian\`（通过 `sync.cmd` 白名单同步）  
> 最后更新：2026-11-26

---

## 一、版本演进与里程碑交接记录

| 日期 | 阶段 | 核心变更摘要 |
|---|---|---|
| 2026-11-12 ~ 11-14 | v0.2 ~ v1.0（单机基础版） | 建立单文件前端 `index.html` + 标准库后端 `server.py`；实现五位评审角色、流式代理、本地 PDF.js/Mammoth 解析、原文逐字定位与待核实分流、`archive/` 历史评审与 `collection/` 藏稿阁；方法论模型从 `qwen3.7-max` 迁移至 `kimi-k2.6`（解决思考 token 吃光正文问题）；全站统一主 `key.txt`（保留 `key2.txt` 回落机制）。 |
| 2026-11-23 上午 | v1.5（学科参考库第一版） | 完善 `team_store.py`（SQLite WAL）并接入 `server.py`；建成独立于历史/收藏的「学科参考库」（预置教育学 5 份资料）；上线轻量贡献弹窗（链接元数据补齐 + Word/PDF 速选原段 + 同篇多师评注合并）；文献接进批改（严格隔离可核对原段 vs 仅题录推荐阅读）；意见书上线「查看依据」并排对照与独立「引用恰当 / 不适用于此处」纠错。 |
| 2026-11-23 下午 | v1.8（全栈工作流升级 + 轻量模块化） | 保持零构建前提下从 `index.html` 拆出 `app.css` 与 `library.js`；参考库升级多学科（新增「AI 与社会学」）、编辑/删除、方法标签混合召回、以及「不适用于此处」原因反哺下一次批改；意见书上线「导出学生版（Markdown / Word）」；等候评阅区加入五位评审实时头像与摘要；统一「历史评审」「我的收藏」「评审讨论」为宣纸书案浅色系；讨论流升级实时 Markdown 解析与 4 类语义色标；上线单行追问引用条与划词悬浮工具栏（引用/加粗/高亮/加入总评/复制）；新增 `sync.cmd` 与 `test_smoke.py`。 |
| 2026-11-24 | v2.0（网页抓取提炼 + 全站教程 + 学术视觉大升级） | `server.py` 新增 `/api/library/ingest-url`（单次抓取公开网页题录与正文 + AI 提炼 1–3 段原段 + 逐字防幻觉硬校验 + 教师勾选确认入库）；全站 11 个页面与弹窗上线右上角 `?` 新手教程模式（含 `<dialog>` Top Layer 自动挂载）；定制生成书院全景底图、双侧古籍边饰、六大弹窗横幅与 3 张藏书票贴纸，并编写 38 种 SVG 纹样与线稿图标库 `ornaments.js`（全站共 51 种学术装饰元素）；首页上线实时数据概览带与可交互五位评审详情条。 |
| 2026-11-26 | v2.0 交付归档 | 全面重写并补齐 `README.md`、`PRD.md`、`HANDOFF.md`、`SYSTEM_LOG.md` 与 `key.txt.example`，完成前后端安全打包交付。 |

---

## 二、接手必读：模块职责与修改边界

### 前端（零构建，4 个核心文件）
1. **`index.html`**：页面 DOM 结构、主控 JS（角色定义 `ROLES`/`ALL()`、流程引擎 `buildPlan`/`execStep`/`runDyn`、报告核验与渲染 `inspectIssue`/`renderReport`、讨论富文本渲染 `renderChatRich`、划词工具栏 `#selToolbar`、11 页新手教程 `renderTour`）。
2. **`app.css`**：全站所有视觉样式。**铁律：新颜色只准定义在 `:root` 并通过 `var()` 引用，禁止在组件样式里散落写死 hex 色值**。
3. **`library.js`**：学科参考库浏览与多学科切换、轻量贡献与编辑/删除、批量网页抓取入库 (`#ingestView`)、并排依据核对 (`#evidenceView`)、引用纠错及误用原因提交、学生版 Markdown/Word 导出。
4. **`ornaments.js`**：38 种学术 SVG 纹样/印章/线稿图标集合（`window.GJ_ORNAMENTS`）及自动按钮图标增强 `enhanceAcademicOrnaments()`。

> **修改前端后**：`index.html` 引用 `app.css?v=...`、`ornaments.js?v=...`、`library.js?v=...`；如果做了较大前端改动，请同步递增版本号参数（并在 `server.py` 保持 `Cache-Control: no-cache`），防止用户浏览器标签页命中 Blink MemoryCache 旧脚本。

### 后端（零 pip 依赖，2 个核心文件）
1. **`server.py`**：
   - `send_head()` 采用**白名单静态放行**（新增前端静态文件或图片格式时**必须同步加入白名单**，否则 404）。
   - `_proxy()` 流式透传上游网关（`UPSTREAM = https://tokendance.space/gateway/v1`）；`/api/assist/*` 走 `KEY2`（无 `key2.txt` 时自动回落 `KEY`——**刻意保留的兼容设计，切勿“修复”删除回落**）。
   - `fetch_article_content()` + `distill_article_with_ai()` + `verify_verbatim_passage()` 负责公开网页抓取与 AI 提炼。
2. **`team_store.py`**：
   - 管理 `library/team.sqlite3`（WAL 模式 + 自动 `PRAGMA table_info` 增量迁移 + `_seed_missing_disciplines()` 按学科补齐种子资料）。
   - 严禁把 `archive/` 或 `collection/` 混入参考库检索。

> **修改后端后**：必须彻底结束旧的 `python server.py` 进程再重新启动（见下方第 2 条血泪坑）。

---

## 三、血泪避坑清单（前任实测踩过，务必避开）

1. **JS 暂时性死区（TDZ）导致全页变“静态网站”**：
   - 曾因 `let PLAN = buildPlan()` 排在 `const state = {...}` 声明之前，而 `reportTask()` 读取了 `state.refLibrary`，导致页面加载时直接抛出 `ReferenceError: Cannot access 'state' before initialization`，中断后续所有事件绑定。
   - **铁律**：`const state` 必须永远声明在 `buildPlan()` 首次调用之前；改完 JS 务必用浏览器或 Node 验证 0 报错。
2. **Windows `SO_REUSEADDR` 导致旧 `server.py` 幽灵占位**：
   - `ThreadingTCPServer` 设了 `allow_reuse_address = True`。在 Windows 上若旧进程没杀干净就起新进程，新进程不会报端口冲突，但浏览器请求仍会被旧进程接走，导致新接口稳定 404！
   - **铁律**：重启后端前务必先清理 8765 端口监听进程（`Get-NetTCPConnection -LocalPort 8765 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`）。
3. **Clash / TUN 透明代理的 `198.18.0.0/15` Fake-IP 被 SSRF 检查误拦**：
   - Python 3.11+ 中 `ipaddress.ip_address('198.18.x.x').is_private` 为 `True`。用户机器开代理时，`arxiv.org` 等公网域名会解析成 `198.18.x.x`，导致 `_is_public_host()` 误杀全部外网抓取。
   - **已修复**：`_is_public_host()` 显式放行 `198.18.0.0/15`，同时继续严格拦截 `localhost`、回环、RFC 1918 私有内网和链路本地地址。
4. **`export.arxiv.org` 重复慢请求导致抓取超时**：
   - 早期 `fetch_article_content()` 先调 `resolve_reference_meta()` 查 `export.arxiv.org`，再自己查一次 `export.arxiv.org` 和 `/html/`，耗时高达 56 秒。
   - **已修复**：改为单次 `GET https://arxiv.org/abs/<id>` 同时解析 `<meta name="citation_*">` 题录与正文段落，耗时降至数秒。
5. **原生 `<dialog>` Top Layer 遮挡悬浮层**：
   - 原生 `dialog.showModal()` 处于浏览器 Top Layer，任何挂在 `<body>` 里的 `z-index: 9999` 浮层都会被它盖住。
   - **已修复**：新手教程 `#tourLayer` 在 `renderTour()` 时会自动检测最顶层打开的 `<dialog>` 并动态挂载到该 `<dialog>` 内部；按 `Esc` 时在捕获阶段优先拦截退出教程，避免误关弹窗。
6. **CSS Grid 滚动容器压缩子元素**：
   - `#libBody` / `.ingest-body` 等带 `flex: 1; min-height: 0; overflow: auto` 的滚动区，若用 `display: grid` 且未定行高，顶部横幅容易被压缩或与首卡重叠。
   - **铁律**：弹窗内垂直滚动列表统一用 `display: flex; flex-direction: column;` 且子项 `flex: none;`。
7. **思考型模型 `max_tokens` 吃光正文**：
   - `qwen3.7-max`、`deepseek-v4.1-flash` 等思考型模型会把绝大部分额度花在隐形推理上，正文返回为空。换默认模型前务必先用 `curl` 实测正文 token 占比，并在 `getCfg()` 里给老用户写 `localStorage` 迁移逻辑。
8. **模型输出非合法 `refId` 防护**：
   - `handleReport()` 强校验模型输出的 `refId` 必须存在于本次 `state.refLibrary.verifiable`（且 `passage` 非空）；仅题录文献（`bibOnly`）严禁进入 `refId`，只能放进 `recommendedReadings`。

---

## 四、改完代码的标准验证与发布流程

```powershell
# 1. Python 语法检查
python -m py_compile D:\work\paper-chat\server.py D:\work\paper-chat\team_store.py

# 2. 运行自动化冒烟回归（测试多学科、合并评注、标签召回、误用反哺、编辑删除、HTML清洗、逐字校验、DOM ID完整性）
python D:\work\paper-chat\test_smoke.py

# 3. 清理旧进程并重启后端（若改了 server.py / team_store.py）
Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
python D:\work\paper-chat\server.py

# 4. 同步白名单公开文件到发布副本 D:\gaojian（不覆盖 key.txt 和用户数据）
D:\work\paper-chat\sync.cmd
```

---

## 五、下一阶段优先建议（可直接开工）

1. **五视角并行并发提速 + 思考流可视化**：
   - 当前第一轮 3 位初评（审稿人/方法论/语言编辑）与第二轮 3 位回应仍为串行排队，改成 `Promise.all` 并行并发可直接把评阅总耗时砍半以上；
   - `server.py` 的 `_proxy()` 从 `resp.read(1024)` 改为按行 `for line in resp:` 立即 `flush`；
   - `callLLM()` 捕获 `delta.reasoning_content`，在等待卡片和气泡顶部实时展示折叠的“正在推敲…（已用时 Xs）”，并提供「标准复核 / 快速评阅」双模式。
2. **多人院系部署完善**：当设置 `GAOJIAN_AUTH_MODE=team` 时，在前端补齐轻量的教师口令登录弹窗，并按教师 ID 隔离 `archive/` 目录。
