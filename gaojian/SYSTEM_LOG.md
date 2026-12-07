# 稿见（GAOJIAN）· 详细系统日志与运行技术档案（SYSTEM_LOG）

> 文档类型：系统架构、接口契约、数据库 Schema、安全审计与实测运行日志  
> 记录范围：v1.0 → v2.0（截至 2026-11-26）  
> 运行环境：Windows 10/11 · Python 3.13（标准库）· SQLite 3（WAL 模式）

---

## 一、系统运行时架构

```
浏览器 (index.html + app.css + library.js + ornaments.js + vendor/PDF.js & Mammoth)
   │  同源 HTTP (http://127.0.0.1:8765) 或 file:// 降级直连本机后端
   ▼
server.py (ThreadingTCPServer, 默认 127.0.0.1:8765)
   ├── 静态白名单托管：/, /index.html, /app.css, /library.js, /ornaments.js,
   │                   /logo.svg, /img/*.png (24 张), /vendor/* (PDF.js + cmaps + Mammoth)
   ├── 本地持久化存储：
   │     ├── archive/<sessionId>.json       （原子写：NamedTemporaryFile + os.replace）
   │     ├── collection/<sessionId>.json    （藏稿阁独立快照副本）
   │     └── library/team.sqlite3           （TeamStore SQLite WAL 数据库）
   ├── 公开网页采集器：
   │     └── SSRF 校验 (_is_public_host) → 单次抓取 HTML → 清洗正文 → 上游 AI 提炼 → 逐字核验
   └── 上游模型流式代理：
         ├── /api/chat/completions          → UPSTREAM (主 KEY)
         ├── /api/assist/chat/completions   → UPSTREAM (KEY2，无则回落 KEY)
         └── /api/models                    → UPSTREAM (模型列表)
```

---

## 二、完整 HTTP 接口清单

| 方法 | 路径 | 职责 | 关键参数 / 返回 |
|---|---|---|---|
| `GET` | `/api/status` | 健康检查与模式查询 | `{"app": "gaojian", "authMode": "local\|team"}` |
| `GET` | `/api/archive` | 历史评审列表 / 单条全文 | 无参返回轻量列表；`?id=<sid>` 返回完整 JSON |
| `POST` | `/api/archive` | 保存或更新历史评审 | JSON 会话快照，服务端写入 `savedAt` 并原子落盘 |
| `DELETE` | `/api/archive?id=<sid>` | 删除单条历史评审 | `{"ok": true}` |
| `GET` | `/api/collection` | 藏稿阁列表 / 单份全文 | 无参返回带 `_coll_summary` 摘要列表；`?id=<sid>` 返回全文 |
| `POST` | `/api/collection` | 收录到藏稿阁 | `{"id": "<sid>"}` 从 `archive/` 复制并打 `collectedAt` |
| `DELETE` | `/api/collection?id=<sid>` | 移出藏稿阁 | 不影响 `archive/` 原记录 |
| `GET` | `/api/library` | 读取学科参考库 | 可选 `?discipline=...`；返回 `disciplines`, `works`（按论文聚合多师评注）, `totalWorks`, `verifiableWorks` |
| `GET` | `/api/library/fulltext?id=<eid>` | 获取条目附带的授权全文 | `{"fulltext": "..."}` |
| `POST` | `/api/library/resolve` | 解析链接 / DOI 题录 | `{"url": "..."}` → 依次尝试 Crossref / arXiv / HTML `<meta>` |
| `POST` | `/api/library/ingest-url` | 抓取公开网页并由 AI 提炼 | `{"url": "...", "discipline": "..."}` → 返回 `fetched`, `aiUsed`, `meta`, `tags`, `passages[{locator, passage, note, verified}]` |
| `POST` | `/api/library/contribute` | 新增参考库资料 / 合并评注 | 校验 `consent===true`、URL/DOI、定位与来源；同篇自动合并 |
| `POST` | `/api/library/update` | 编辑已有参考库条目 | `{"entryId": <int>, ...}` 更新题录、原段、评注与标签 |
| `DELETE` | `/api/library?entryId=<eid>` | 删除单条参考库评注/选段 | 若对应论文已无任何条目则级联清理 `works` |
| `POST` | `/api/library/retrieve` | 为批改检索学科参考库 | `{"paper", "criteria", "discipline"}` → 严格分池返回 `{"verifiable": [...], "bibOnly": [...]}` |
| `POST` | `/api/library/feedback` | 提交独立引用纠错反馈 | `{"review", "issue", "entry", "verdict", "reason", "contributor"}` → 返回最新统计 `stats` |
| `GET` | `/api/auth/status` | 查询院系登录态 | `{"mode", "user"}` |
| `POST` | `/api/auth/login` | 院系口令登录 | `{"code": "..."}` → `{"ok": true, "token", "id", "name"}` |
| `POST` | `/api/auth/logout` | 退出登录 | Bearer Token 注销 |
| `GET/POST` | `/api/*` & `/api/assist/*` | 上游 OpenAI 兼容网关代理 | 流式透传（SSE），HTTPError 4xx/5xx 原样透传前端 |

---

## 三、SQLite 数据库 Schema（`library/team.sqlite3`）

启用 `PRAGMA journal_mode=WAL` 与 `PRAGMA foreign_keys=ON`，支持启动时自动执行 `ALTER TABLE` 增量迁移：

```sql
teachers (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  credential TEXT UNIQUE          -- SHA-256 口令摘要；本机免登教师为 NULL
)

sessions (
  token TEXT PRIMARY KEY,         -- SHA-256 会话令牌摘要
  teacher INTEGER NOT NULL REFERENCES teachers(id),
  expires INTEGER NOT NULL        -- Unix 时间戳（默认 24 小时）
)

works (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  year TEXT NOT NULL,
  venue TEXT NOT NULL,
  url TEXT NOT NULL,
  doi TEXT NOT NULL,
  identity TEXT NOT NULL UNIQUE,  -- SHA-256(normalize(title + author + year))
  discipline TEXT NOT NULL DEFAULT '教育学与教学研究',
  version TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ''
)
-- 唯一索引：works_doi ON works(doi) WHERE doi!=''

entries (
  id INTEGER PRIMARY KEY,
  work INTEGER NOT NULL REFERENCES works(id),
  owner INTEGER NOT NULL REFERENCES teachers(id),
  kind TEXT NOT NULL,             -- '评阅要求' | '同行研究示例'
  passage TEXT NOT NULL,          -- 可核对原段（非空才允许支撑具体批评）
  locator TEXT NOT NULL,          -- 章节 / 页码定位
  note TEXT NOT NULL,             -- “这篇文章适合用来说明什么？”
  fulltext TEXT NOT NULL,         -- 可选授权全文（须 fullConsent===true）
  signature TEXT NOT NULL,        -- 去重签名
  tags TEXT NOT NULL DEFAULT '',  -- 逗号分隔方法/问题标签
  created_at TEXT NOT NULL DEFAULT '',
  UNIQUE(work, owner, signature)
)

feedback (
  teacher INTEGER NOT NULL REFERENCES teachers(id),
  review TEXT NOT NULL,           -- 会话 sessionId
  issue TEXT NOT NULL,            -- 意见序号键（如 i1）
  entry INTEGER NOT NULL REFERENCES entries(id),
  verdict TEXT NOT NULL,          -- '引用恰当' | '不适用于此处' | '待核对'
  reason TEXT NOT NULL DEFAULT '',-- 不适用原因（反哺下次批改 cautionNotes）
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(teacher, review, issue, entry)
)
```

---

## 四、浏览器本地存储键（`localStorage`）

| Key | 用途 |
|---|---|
| `gj_session` | 当前进行中或刚打开的评阅会话完整快照（含 `refLibrary`、逐条 `decision`、`refFeedback`、`refFeedbackReason`、`facultyNote`） |
| `gj_cfg` | 模型绑定配置、备选降级链 `fallback`、动态点名开关 `dyn`（自动迁移旧默认模型） |
| `gj_customRoles` | 用户自定义的评审视角列表（`id`, `name`, `av`, `bg`, `color`, `persona`, `brief`） |
| `gj_largeText` | 阅读字号开关（`'1'` = 22.5px 放大字号，默认 18px） |
| `gj_teacherName` | 本机默认贡献/反馈署名（为空时默认为 `本机评阅教师`） |
| `gj_discipline` | 当前选中的参考库学科（默认 `教育学与教学研究`） |

---

## 五、默认模型路由配置

| 角色 | 角色 Key | 默认模型 | 通道 | 备注 |
|---|---|---|---|---|
| 主编 | `chair` | `deepseek-v4-pro` | `/api/assist/` | 开场点名 & 整理 JSON 意见书 |
| 审稿人 | `reviewer` | `glm-5` | `/api/` | 论点与证据边界 |
| 方法论 | `methodologist` | `kimi-k2.6` | `/api/` | 11-14 从 `qwen3.7-max` 迁移 |
| 语言编辑 | `linguist` | `qwen3.5-flash` | `/api/` | 结构与学术表达、现场改写 |
| 辩护人 | `defender` | `minimax-m2.5` | `/api/` | 交叉复核与反证平衡 |
| 网页语料提炼 | 服务端直调 | `qwen3.5-flash` (降级 `glm-5`) | `KEY2 or KEY` | `/api/library/ingest-url` |
| 备选降级链 | `fallback` | `glm-5,qwen3.5-flash` | 网关自动切换 | 主模型全忙时自动降级 |

---

## 六、安全与隐私审计项

- **静态文件白名单**：`server.py` 仅允许访问显式声明的前端资源与 `/img/*.png`、`/vendor/cmaps/*.bcmap`；访问 `key.txt`、`server.py`、`team.sqlite3`、`archive/` 等任意未放行路径一律返回 `404`。
- **Origin 校验**：`parse_request()` 拦截非同源且非 `null` 的跨站请求（返回 `403`）。
- **SSRF 防护**：`_is_public_host()` 禁止 `localhost`、`.local`、回环、私有内网与链路本地地址；兼容本地透明代理 `198.18.0.0/15` Fake-IP 网段；HTML 读取上限 384 KB，超时 10–12 秒。
- **防 XSS 与防幻觉**：讨论流 `renderChatRich()` 先全量转义 `& < >` 再渲染 Markdown；参考库引文通过 `verify_verbatim_passage()` 与 `handleReport()` 双重校验。
- **缓存控制**：`/`, `/index.html`, `/app.css`, `/library.js`, `/ornaments.js` 响应头均附带 `Cache-Control: no-cache`，前端引用带 `?v=...` 版本号。

---

## 七、系统运行与实测审计日志（2026-11-23 ~ 2026-11-26）

| 时间 | 测试项 | 验证方式 | 结果 | 备注 / 修复记录 |
|---|---|---|---|---|
| 2026-11-23 13:52 | `TeamStore` 学科参考库、合并评注、分离检索与引用反馈 | 自动化脚本 | **PASS** | 预置 5 份资料（4 可核对 + 1 仅题录）全部通过 |
| 2026-11-23 14:24 | 浏览器首屏交互诊断 | 实机浏览器 | **FAIL → FIXED** | 发现 `PLAN = buildPlan()` 早于 `const state` 触发 TDZ `ReferenceError`，调序修复后 0 报错 |
| 2026-11-23 14:28 | `/api/library` 404 排查 | 实机浏览器 | **FAIL → FIXED** | 发现旧进程占位 8765 端口（Windows `SO_REUSEADDR`），清端口重启后 200 OK |
| 2026-11-23 15:17 | 定制插画与参考库横幅加载 | 实机浏览器 | **FAIL → FIXED** | 发现 `#libBody` Grid 布局压缩 `.lib-hero`，改为 Flex 定高流式布局后零遮挡 |
| 2026-11-23 15:40 | 模块化拆分（`app.css` + `library.js`）、多学科切换、学生版导出与误用原因反哺 | `test_smoke.py` + 实机浏览器 | **PASS** | 0 控制台报错；`AI 与社会学` 3 份资料、导出按钮及 `POST /api/library/feedback` 均 200 OK |
| 2026-11-23 16:10 | 实战案例《硅基小镇与合成受访者》评审讨论富文本渲染 | 实机浏览器 | **PASS** | 0 裸露 `**`，渲染 49 条列表项与 22 个语义色标 |
| 2026-11-23 16:17 | 追问单行引用条（`#replyQuoteBar`） | 实机浏览器 | **PASS** | 引用条单行省略悬浮于输入框上方，输入框保持空白聚焦，`✕` 清理正常 |
| 2026-11-23 16:22 | 划词悬浮工具栏（`#selToolbar`） | 实机浏览器 | **PASS** | 5 按钮正常弹出，`B 加粗` 生成 `strong.user-bold`，`引用追问` 自动路由至对应评审 |
| 2026-11-24 14:59 | 网页抓取实测 `arxiv.org/abs/2209.06899` | 实机浏览器 | **FAIL → FIXED** | 依次修复 Clash `198.18.0.0/15` Fake-IP 误拦与 `export.arxiv.org` 双重慢请求；复测返回 `200 OK`，完整提取题名/6位作者/年份/DOI/10段正文并通过逐字核验 |
| 2026-11-24 15:46 | 新手教程 `?` 气泡与 11 页弹窗 Top Layer 挂载 | 实机浏览器 | **PASS** | 修复顶部状态条遮挡（移至底部居中），`#libView` / `#evidenceView` 顶层挂载与 `Esc` 优先退教程全部通过 |
| 2026-11-24 16:47 | 全站 51 种学术装饰元素（24 张 PNG + 38 种 SVG） | 实机浏览器 | **PASS** | 全部资源 HTTP 200，0 报错，0 横向溢出 |
| 2026-11-24 17:06 | 书院全景底图、双侧边饰、实时数据带与可交互五位评审卡 | 实机浏览器 | **PASS** | `study-backdrop.png` & `folio-side-ornament.png` 200 OK，实时数 `8 / 9 / 2`，点击评审卡顺滑展开分工与模型 |
| 2026-11-26 13:25 | 完整文档归档与安全打包交付 | `test_smoke.py` + ZIP 校验 | **PASS** | 不含 `key.txt`、不含缓存垃圾，前后端+文档+离线解析库全量打包 |

---

## 八、常见排障速查

1. **浏览器一直显示旧页面或按钮没反应**：按 `Ctrl+F5` 强刷，或打开开发者工具 Network 勾选 `Disable cache`；确认地址栏是 `http://127.0.0.1:8765/`。
2. **模型请求返回 404 或超时**：若本机开启 Clash / V2ray 等系统代理，请把 `127.0.0.1` 与 `localhost` 加入代理直连绕过列表；确认同目录 `key.txt` 存在且未过期。
3. **改了 `server.py` 但新接口仍 404**：旧进程仍在占用 8765 端口，先终止旧 `python.exe` 再重启。
4. **PDF 导入提示提取文字太少**：该 PDF 为图片扫描版，请先做 OCR 或直接复制粘贴正文。
