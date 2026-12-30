# 🎨 FreeImg

> 基于 Gitee AI FLUX.2-klein-4B 的免费 AI 图片生成器，内置 18000+ AI 提示词库与 12 种预设风格，每天可免费生成 100 张。

白嫖 Gitee AI 的 FLUX.2-klein-4B 模型，只需一个免费体验访问令牌，即可开启你的 AI 创作之旅（模型只生成无文字底图，中文标题请后期叠加）。

## ✨ 功能特性

| 特性 | 说明 |
|------|------|
| ⚡ 极速生成 | 基于 FLUX.2-klein-4B 模型，约 10~14 秒生成无文字底图（默认 1536×1024，宽高 1024~2048） |
| 🆓 完全免费 | 每天约 100 张免费体验生成额度 |
| 🎨 风格预设 | 12 种预设风格（公众号封面、小红书封面、知识卡片、海报、手绘、赛博朋克等），按平台分组，一键套用 |
| 📐 多尺寸支持 | 3:2（默认）/ 1:1 / 4:3 / 3:4 / 2:3 / 16:9 / 9:16 七种比例，适配公众号、小红书等平台 |
| 📚 提示词库 | 内置 18000+ 精选 AI 提示词，按用途 / 风格 / 主体分类，支持关键词搜索；每条有独立详情页 `/prompts/<slug>`，可复制提示词或一键送去生成 |
| 🗑️ 历史记录 | 自动保存生成记录，支持单条删除、一键重新下载 |
| ☁️ 图床上传 | 一键把生成图上传到你的 GitHub 图床（与 img.shenzjd.com 共用图床仓库，自动跟随图床站配置的分支与目录），外链自动复制，换设备不丢图 |
| 🔒 隐私安全 | API Key 仅保存在本地浏览器，不会上传到任何第三方服务器 |
| 📱 多端适配 | 响应式设计，电脑、平板、手机都能流畅使用 |
| 🌓 深色/浅色 | 跟随系统自动切换深色与浅色主题 |

## 🗂️ 风格预设

| 平台 | 预设风格 |
|------|----------|
| 微信公众号 | 公众号封面、知识卡片 |
| 小红书 | 小红书封面、金句卡片、图文卡片 |
| 通用风格 | 海报封面、手绘涂鸦、复古胶片、赛博朋克、水彩插画、3D 卡通、中国风国潮 |

选择风格后会自动附加风格描述并切换到推荐尺寸，也可以不选，直接使用自己的提示词。

## 🚀 在线体验

访问官网即可使用：**[FreeImg 在线生成](https://freeimg.shenzjd.com/)**

## 📖 使用教程

获取免费访问令牌，三步开始你的 AI 创作：

### 第一步：登录 Gitee AI 平台

打开 [https://ai.gitee.com/serverless-api](https://ai.gitee.com/serverless-api) 并登录你的 Gitee 账号。

![登录 Gitee AI 平台](https://cdn.jsdmirror.com/gh/wu529778790/img.shenzjd.com@master/blog/imgx-20260901-114704-pcrs.png)

### 第二步：选择一个模型

下滑页面，随便点开一个模型进入详情页，点击「在线体验」。

![选择一个模型](https://cdn.jsdmirror.com/gh/wu529778790/img.shenzjd.com@master/blog/imgx-20260901-114812-72nk.png)

### 第三步：添加令牌并复制

点击「API」→「添加令牌」，下方代码中的星号会变成你的令牌，复制该值即可回到页面使用。

![添加令牌并复制](https://cdn.jsdmirror.com/gh/wu529778790/img.shenzjd.com@master/blog/imgx-20260901-115033-kbmw.png)

> 💡 **提示**：令牌是免费体验访问令牌，每天有 100 张免费生成额度，2K 分辨率，无任何限制。注意：账号绑定手机号，请保护个人隐私，勿随意分享你的令牌。

## 🛠️ 本地开发

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 生产构建
npm run build

# 启动生产服务器
npm start
```

## 📦 技术栈

- [Next.js 14](https://nextjs.org/) - React 框架
- [React 18](https://react.dev/) - UI 框架
- [TypeScript](https://www.typescriptlang.org/) - 类型系统
- SQLite（Node 内置 `node:sqlite`，只读）- 提示词库数据库，文件随仓库/镜像分发
- [Gitee AI](https://ai.gitee.com/) - 图片生成 API（FLUX.2-klein-4B）

## 🛡 访问守卫（bot-guard）

`lib/bot-guard.ts` 对全部 `/api/*` 生效：**不是真人就直接封 IP**。

判定（命中即封，返回 403 + `Retry-After`，不透露判定细节）：

- IP 落在整段拉黑名单（`BLOCK_CIDRS`：SemrushBot 两个 /24 + 2026-12-30 抓取爬虫实测的腾讯云/阿里云/华为云 /16）→ 永久封（直接 403，不逐 IP 记账）
- UA 不像真实浏览器（curl / wget / python / axios / go-http-client / node-fetch / headless 等）→ **永久封**。搜索引擎爬虫（Googlebot / bingbot / Baiduspider / DuckDuckBot / YandexBot / Applebot 等）与已知 AI 爬虫（GPTBot / OAI-SearchBot / ClaudeBot / PerplexityBot / Bytespider / meta-externalagent 等，名单见 `AI_BOT_RE`）**豁免这条**：它们同样不像真实浏览器，但页面需要被收录、被 AI 搜索引用，改走下面的频率闸（不永久封，超限只走累进封）
- UA 伪装成 Chrome 但 `sec-ch-ua` 里漏出 `HeadlessChrome` 的无头浏览器 → 永久封（真浏览器不会发这个值；缺这个头不惩罚，防 CDN 不透传误杀）
- 已知爬虫（搜索引擎 + AI）不受 UA 闸影响，走单独的 300 次/分钟额度；页面 Cookie 闸同样豁免它们
- 已知爬虫名单见 `SEARCH_BOT_RE` / `AI_BOT_RE`（`lib/bot-guard.ts`）；ShapBot、SemrushBot 等未列入的新爬虫仍按 `not_browser` 永久封
- 请求 `pageSize > 50` → **永久封**。页面自身只用 24 条，会这么调的只有外部程序；这条专门堵「低频抓取」——线上有来源每 10 分钟拉一次 `page=1&pageSize=100`，频率永远撞不到每分钟阈值
- 同 IP 每分钟请求数超过阈值（API 40、页面 90；搜索引擎与 AI 爬虫单独 300）→ 累进封

封禁表在进程内存，重启清空。时长分两类：明确机器特征（脚本 UA、大分页）直接**永久**；频率超限可能是真人误判，给自愈机会，累进 `1h → 24h → 7d → 30d`。真浏览器 UA（含微信内置浏览器 / 小程序 WebView）不受 UA 闸影响。

浏览器预取 / 软导航产生的 RSC 请求（带 `next-router-prefetch` / `rsc` 头或 `?_rsc=` 参数）单独记一笔、默认 300 次/分钟，不挤占正常请求额度。2026-10-26 首版用 40 次/分钟上线后，`/prompts` 页面几十个分类链接的预取把额度刷满，误封了 4 个真实设备，因此：页面内指向动态路由的 `<Link>` 一律 `prefetch={false}`（省掉几十次无谓 SSR），守卫侧再把这类请求单独计量。

**页面 Cookie 闸（2026-12-30）**：`/prompts` 与 `/prompts/<slug>` 在 UA/频率闸之后还有一道一次性 JS 挑战 —— 不带 `fi_gate=1` Cookie 的非已知爬虫请求，会收到一个极小的 `no-store` 挑战页，脚本写入 Cookie 后立即 reload 拿到正文；已知爬虫（搜索引擎 + `AI_BOT_RE` 里的 AI 爬虫）直接放行。来源：2026-12-23 起一个分布式爬虫用 6,700+ 个轮换 IP（住宅代理 + 云主机）日均抓走 3,000~8,600 个详情页，UA 伪装成 65 种真实浏览器、连 `Sec-Fetch-*` / `Accept-Language` / 站内与 `google.com` referer 都按浏览器模板伪造，但**不执行 JS、不带 Cookie**（临时 `ksj` 扩展日志实测 `has_cookie=0`），单 IP 只抓一页所以原有 UA/频率闸拦不住。Next 中间件里 RSC/预取头与 `?_rsc` 参数会被 Next 剥掉，挑战对预取/RSC 一律统一生效（客户端收到非 flight 响应会回退整页导航，随即正常过挑战）。

**2026-12-30 上线后的补强**：部署后日志发现约 1/4~1/3 的抓取客户端能执行 JS（收到挑战页后 1~3 秒 reload 拿到正文），且这些 IP 全在腾讯云 / 阿里云 / 华为云（AS132203、AS45090、AS45102、AS136907，whois 核对）；消费级宽带/住宅代理段多不执行 JS，已被 Cookie 闸挡住。因此补了两层：① 挑战页脚本加入自动化指纹判定（`navigator.webdriver`、Chromium 的 `navigator.platform` 与 UA 系统一致性、桌面 Chromium 的 `navigator.plugins` 为 0），未通过不写 Cookie，永远停在挑战页；② `BLOCK_CIDRS` 加入日志实测出的腾讯云/阿里云/华为云 /16 网段（约覆盖该类流量的 84%），命中直接永久 403，不再逐 IP 记账（防内存表被轮换 IP 撑爆）。局限：能执行 JS 且伪造完整指纹的住宅代理爬虫仍可通过挑战；EdgeOne 已缓存的正页（TTL 60 秒窗口内）仍会直接返回给无 Cookie 请求。

> 自己调试时注意：`/api/prompts?pageSize=100` 现在会永久封掉你的出口 IP。请用 `x-freeimg-key` 头带通行证，或把 IP 加进 `BOT_GUARD_ALLOW_IPS`。
>
> 用 curl / 脚本 UA 冒烟 `/prompts` 页面同样会被永久封，而且页面侧守卫读不到运行时 env，通行证与白名单都不生效（封禁表在进程内存，重启容器才清）。2026-12-25 部署后用 curl 冒烟，出口 IP 被封了 3 小时。探测线上页面请带浏览器 UA（`curl -A 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) …'`），或只测不经过守卫的 `/`。2026-12-30 起 `/prompts*` 另有 Cookie 闸：带浏览器 UA 的 curl 拿不到 Cookie，只会收到 `X-Page-Gate: challenge` 挑战页（不会被封），要验正文需带 `Cookie: fi_gate=1`。

覆盖范围：

- 全部 `/api/*` —— route handler 内调用守卫，读运行时 env，`BOT_GUARD_KEY` / `BOT_GUARD=off` 随时可调
- `/prompts` 与 `/prompts/<slug>` 页面 —— `src/middleware.ts` 拦截（matcher 写 `/prompts` 与 `/prompts/:path*`）。两者都是 `force-dynamic`，每翻一页 / 每打开一条详情都要查库 + SSR 渲染，爬虫循环抓取等于持续打库；详情页 URL 已全部写进 `sitemap.xml`，Googlebot 等搜索引擎爬虫与 GPTBot 等 AI 爬虫走 300 次/分钟的独立额度，不会被 UA 闸挡
- `/sitemap.xml` 由 `app/sitemap.ts` 生成（`force-dynamic`，构建期不解压数据库，只能在请求时查库）：主页面 `/`、`/prompts` + 全部去重后的 `/prompts/<slug>`（约 1.7 万条，缓存 24 小时）。`/prompts?category=N&page=N` 这类查询变体一律 `noindex, follow` 且 canonical 指向 `/prompts`，不进 sitemap
- 静态页 `/` 不拦（构建期已预渲染成静态 HTML，不吃服务端算力）

⚠ 两个落地约束：

1. `middleware.ts` 必须放 `src/` 下。本项目存在遗留的 `src/pages`（只有 CSS），Next 会把 pagesDir 认成 `src/pages` 并只在 `src/` 里查找 middleware，放项目根目录会被**静默忽略**（`middleware-manifest.json` 为空、构建日志不会报错）。
2. edge runtime 的 `process.env` 是构建时内联的，所以页面守卫的阈值（`logger`/90 次每分钟、`BOT_GUARD_SEARCH_BOT_RATE_PER_MIN`）都写在构建时的 `src/middleware.ts`/`lib/bot-guard.ts` 内联值里，`BOT_GUARD` 开关与 `BOT_GUARD_KEY` 通行证只对 API 侧生效。页面与 API 的封禁表是两份独立进程内存（middleware 在 edge 沙箱里），但 UA 闸不依赖计数，脚本请求打哪一面都会被各自封掉。

| 环境变量 | 默认 | 说明 |
| --- | --- | --- |
| `BOT_GUARD` | 开 | 设 `off` 整体关闭（应急） |
| `BOT_GUARD_KEY` | 空 | 设置后，请求头 `x-freeimg-key` 命中即放行（自家脚本/对接用） |
| `BOT_GUARD_ALLOW_IPS` | 空 | 精确 IP 白名单，逗号分隔 |
| `BOT_GUARD_RATE_PER_MIN` | 40 | 每 IP 每分钟请求数阈值（API 侧；页面侧固定 90） |
| `BOT_GUARD_SEARCH_BOT_RATE_PER_MIN` | 300 | 搜索引擎与 AI 爬虫单独的每分钟上限（豁免 UA 闸，超限走累进封） |
| `BOT_GUARD_RSC_PER_MIN` | 300 | 预取/软导航的 RSC 请求每分钟上限 |
| `BOT_GUARD_BULK_PAGE_SIZE` | 50 | 大分页判定线，超过即永久封（同时也是 `pageSize` 硬上限） |

客户端 IP 取值链：`eo-connecting-ip`（EdgeOne 注入）→ `x-forwarded-for` 第一段 → `x-real-ip`。

## 🗄 数据库（SQLite 本地只读）

提示词数据存放在 `data/freeimg.db`（约 18k 条 prompts），**运行时只读、零写入、零外部服务**，不存在数据库配额/被打爆的问题（2026-12-28 起替代原线上 Turso，当时免费额度被读流量耗尽）。

- 实现在 `lib/db.ts`：Node 内置 `node:sqlite`（无需第三方原生依赖，Docker Alpine 直接可用），对上层暴露与 libsql 兼容的 `execute(sql, args) => { rows }`
- 数据进仓库方式：压缩为 `data/freeimg.db.gz`（约 29MB）提交，Docker 构建时解压到 `/app/data/freeimg.db`；仓库与镜像内都不放未压缩的 77MB 原文件
- 路径可用 `SQLITE_PATH` 环境变量覆盖，默认相对启动目录解析（含 standalone chdir 的回退）
- 更新数据流程：本地准备好新的 `freeimg.db` → `gzip -k9` 覆盖 `data/freeimg.db.gz` → 提交发版（gzip 后 git 存量约 30MB/次）
- `scripts/import-to-turso.mjs` 等脚本保留为历史工具，运行时已不依赖 Turso

## 🚢 部署

项目内置 `Dockerfile` 与 `nginx.conf`，可通过 Docker 一键部署：

- 构建 Docker 镜像，nginx 托管静态资源与 API 代理
- 推送到 `main` 分支后可通过 CI 自动构建并部署到服务器

线上链路：EdgeOne → 服务器上的 1Panel/OpenResty 反代（`/opt/1panel/www/sites/freeimg.shenzjd.com/proxy/root.conf`）→ 容器 `127.0.0.1:6711`。`next.config.mjs` 里的 CDN 缓存头要生效，反代这一层不能再往响应上叠 `Cache-Control: no-cache` —— 1Panel 反代模板默认带这一行，会让 EdgeOne 对全站零缓存（2026-12-26 实测，静态 JS 与 HTML 全部 `eo-cache-status: MISS`）。反代现在是纯透传，缓存策略全部由 `next.config.mjs` 的 `headers()` 决定，带 `?_rsc=` 的软导航请求由应用自己返回 `no-store`。**在 1Panel 面板里重新保存这个反向代理会把它覆盖回无条件的 no-cache**，保存后记得验证：

```bash
# 连续两次，第二次应为 eo-cache-status: HIT，且 cache-control 里没有 no-cache
curl -sD - -o /dev/null https://freeimg.shenzjd.com/_next/static/chunks/main-app-<hash>.js | grep -iE 'cache-control|eo-cache-status'
```

发版注意：HTML 被边缘缓存，**每次发版之后约一分半内**（`s-maxage=60` + `stale-while-revalidate=30`），边缘各节点可能仍在返回引用了旧 chunk 的旧 HTML —— 旧 chunk 在新版本里已不存在（404），这类页面的脚本起不来，刷新即恢复。不要指望“只改服务端代码就没有这个窗口”：webpack 运行时的文件名每次构建都可能变，同样的源码只改注释也会变（chunk 映射里两个键的输出顺序不稳定，内容其实相同）。2026-12-26 缓存头还是 600/3600 时实测过：发版 10 分钟后旧首页仍被各节点返回，窗口长度等于两者之和（最长约 70 分钟），所以把 TTL 调短了。要彻底消除，需要在部署后调用 EdgeOne 的缓存刷新 API。

访问地址：`https://freeimg.shenzjd.com/`

## 📄 许可证

仅供学习交流使用。
