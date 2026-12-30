import { NextResponse } from 'next/server'
import { clientIp } from './api-log'

/**
 * 访问守卫:判定「不是真人」直接封 IP。
 *
 * 背景(2026-10-26 日志复盘):9-25~10-26 共 75644 次 /api/prompts 请求,
 * 其中 37812 次是 pageSize=100 的全量翻页(18190 条数据 = 182 页),来源高度集中在
 * 少数 IP(单 IP 9679 次),单秒峰值 12 请求。这些请求把 unstable_cache 刷到 50MB
 * 上限、并让 SSR 反复渲染百张卡片,内存与 CPU 全被白嫖。
 *
 * 判定口径(用户拍板:不是真人直接封,不做累计阈值放行):
 *  0. IP 落在整段拉黑名单(BLOCK_CIDRS)→ 立即封
 *  1. UA 不像真实浏览器(python/curl/axios/go/node-fetch/headless...) → 立即封
 *     (搜索引擎爬虫 Googlebot/bingbot/Baiduspider 与已知 AI 爬虫 GPTBot/ClaudeBot 等
 *      除外:它们不是真人、也不满足浏览器 UA 形态,但页面必须能被收录、被 AI 搜索引用,
 *      走单独的高额度频率闸,不碰 UA 闸)
 *  2. 同 IP 60 秒内请求数超阈值(默认 40) → 立即封
 *  3. 同 IP 60 秒内大分页(pageSize>50)请求超阈值(默认 8) → 立即封
 *
 * 封禁表放进程内存(重启即清),按次数累进:1h → 24h → 7d → 30d。
 * 真浏览器 UA(含微信内置浏览器/小程序 WebView/手机浏览器)一律不受 UA 闸影响,
 * 只有频率闸可能误伤——所以阈值给得比正常浏览宽松一档。
 */

/** 关闭开关:BOT_GUARD=off 时全部放行(线上应急用) */
const GUARD_DISABLED = (process.env.BOT_GUARD || '').toLowerCase() === 'off'
/** 精确 IP 白名单,逗号分隔(自己服务器/自己的程序出口) */
const ALLOW_IPS = new Set(
  (process.env.BOT_GUARD_ALLOW_IPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
)
/** 程序调用通行证:请求头 x-freeimg-key 命中即放行(给自家爬取/对接用) */
const ACCESS_KEY = (process.env.BOT_GUARD_KEY || '').trim()
/** 每分钟请求数阈值(API 接口默认 40;页面侧由 middleware 传 90,给真人筛选留余量) */
const RATE_PER_MIN = Number(process.env.BOT_GUARD_RATE_PER_MIN) || 40
/** 预取/软导航的 RSC 请求每分钟上限:这类请求量大但单次成本等同一次导航,单独放宽 */
const RSC_RATE_PER_MIN = Number(process.env.BOT_GUARD_RSC_PER_MIN) || 300
/**
 * 大分页判定线:超过它说明不是页面在调(页面自身只用 24 条)。
 *
 * 2026-10-27 起改成「单次即永久封」:线上有 4 个来源每 10 分钟拉一次
 * `page=1&pageSize=100`,频率永远撞不到每分钟阈值(1 次/10 分钟),
 * 靠计数闸永远漏 —— 只能按「一个正常人不会这么调接口」直接判机器。
 */
const BULK_PAGE_SIZE = Number(process.env.BOT_GUARD_BULK_PAGE_SIZE) || 50

/** 永久封禁标记(封禁表在进程内存,重启即清,不需要更久的时间戳) */
const PERMANENT_UNTIL = Number.MAX_SAFE_INTEGER

/**
 * 整段拉黑名单(IPv4 CIDR)。
 *
 * 2026-11-04 日志复盘:SemrushBot 换了 20+ 个 IP(85.208.96.x / 185.191.171.x 两个 /24)
 * 轮流抓 /prompts,逐 IP 封禁永远追不上换 IP 速度,只能整段拉黑。这类 SEO 爬虫
 * 不会有真人从同段访问,误伤风险可忽略;以后再发现成段扫站的往这里加。
 *
 * 2026-12-30 日志复盘:分布式抓取爬虫的 IP 约 84% 落在腾讯云 / 阿里云 / 华为云
 * (whois ASN 核对:AS132203 / AS45090 腾讯云、AS45102 阿里云、AS136907 华为云)。
 * 这批云主机 IP 的浏览器能执行 JS,能绕过页面 Cookie 挑战;消费级宽带/住宅代理段
 * 多数不执行 JS,已被 Cookie 闸挡住。这里按日志实测出现的 /16 段整段拉黑。
 * 注意不含 EdgeOne 边缘节点网段(回源 remote_addr),客户端 IP 取 XFF/EO 头,不受影响。
 *
 * 名单写死在代码里而非 env:middleware 跑在 edge 沙箱,运行时 env 读不到
 * (构建时内联),env 改了页面侧也不会生效。
 */
const BLOCK_CIDRS = [
  // SemrushBot(2026-11-04)
  '85.208.96.0/24',
  '185.191.171.0/24',
  // 腾讯云 AS132203 / AS45090(2026-12-30 抓取爬虫实测)
  '43.128.0.0/16', '43.133.0.0/16', '43.134.0.0/16', '43.138.0.0/16', '43.140.0.0/16',
  '43.143.0.0/16', '43.153.0.0/16', '43.156.0.0/16', '43.159.0.0/16', '43.163.0.0/16',
  '43.172.0.0/16', '43.173.0.0/16', '43.179.0.0/16', '49.232.0.0/16', '49.233.0.0/16',
  '62.234.0.0/16', '81.70.0.0/16', '82.156.0.0/16', '82.157.0.0/16', '101.32.0.0/16',
  '101.42.0.0/16', '101.43.0.0/16', '119.28.0.0/16', '120.53.0.0/16', '129.226.0.0/16',
  '140.143.0.0/16', '150.109.0.0/16', '152.136.0.0/16', '42.193.0.0/16',
  // 阿里云 AS45102(2026-12-30 抓取爬虫实测)
  '8.209.0.0/16', '8.211.0.0/16', '8.220.0.0/16', '47.79.0.0/16', '47.82.0.0/16',
  '47.91.0.0/16', '47.245.0.0/16', '47.254.0.0/16',
  // 华为云 AS136907(2026-12-30 抓取爬虫实测)
  '159.138.0.0/16'
]

/** IPv4 点分串 → 32 位整数;格式非法(含 IPv6)返回 null */
function ipv4ToInt(ip: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (!m) return null
  let n = 0
  for (let i = 1; i <= 4; i++) {
    const octet = Number(m[i])
    if (octet > 255) return null
    n = n * 256 + octet
  }
  return n
}

/** IP 落在黑名单 CIDR 内则返回命中的段,否则返回 null(仅支持 IPv4,IPv6 交给其它闸) */
function inBlockedCidr(ip: string): string | null {
  const n = ipv4ToInt(ip)
  if (n === null) return null
  for (const cidr of BLOCK_CIDRS) {
    const [base, bitsStr] = cidr.split('/')
    const bits = Number(bitsStr)
    const baseInt = ipv4ToInt(base)
    if (baseInt === null || !(bits >= 0 && bits <= 32)) continue
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
    if ((n & mask) === (baseInt & mask)) return cidr
  }
  return null
}

function isPermanent(until: number): boolean {
  return until === PERMANENT_UNTIL
}

/** 封禁时长档位(毫秒):首次 1 小时,再犯逐级加长 */
const BAN_LEVELS = [60 * 60 * 1000, 24 * 60 * 60 * 1000, 7 * 24 * 60 * 60 * 1000, 30 * 24 * 60 * 60 * 1000]

const WINDOW_MS = 60 * 1000
/** 频率表最多跟踪的 IP 数,超出先淘汰最早过期的(防表本身涨内存) */
const MAX_TRACKED = 5000

interface BanEntry {
  /** 封禁到期时间戳 */
  until: number
  /** 已封次数(决定下一档时长) */
  level: number
  reason: string
  /** 首次封禁时间,仅用于日志 */
  at: number
}

interface HitEntry {
  /** 窗口内的「正常」请求时间戳(不含预取/软导航的 RSC 请求) */
  times: number[]
  /** 窗口内预取/软导航 RSC 请求时间戳(单独用更宽的阈值) */
  rsc: number[]
}

const bans = new Map<string, BanEntry>()
const hits = new Map<string, HitEntry>()

/** 真实浏览器的 UA 一定是 Mozilla/5.0 (平台...) 形态;脚本类全都不满足 */
const BROWSER_UA_RE = /^Mozilla\/5\.0\s*\([^)]*(?:Windows NT|Macintosh|Mac OS X|X11|Linux|Android|iPhone|iPad|iPod|CPU OS|CPU iPhone|CrOS)[^)]*\)/
/** 伪装成浏览器的自动化工具(UA 里会留痕) */
const AUTOMATION_RE = /HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|webdriver/i

/**
 * 搜索引擎爬虫 UA。它们本来就不满足 BROWSER_UA_RE(不是真人浏览器),
 * 若走 UA 闸会被 `not_browser` 永久封 IP —— 2026-10 线上实测 Googlebot
 * 请求 /prompts?category=14&page=1 已被 403。这里显式豁免 UA 闸,
 * 改用下面的独立高额度频率闸(仍会限流,但不会一上来就永久封)。
 */
const SEARCH_BOT_RE =
  /Googlebot|Google-InspectionTool|AdsBot-Google|bingbot|BingPreview|Baiduspider|DuckDuckBot|YandexBot|Sogou web spider|360Spider|Applebot|Slurp|PetalBot/i

/**
 * AI 助手 / AI 搜索类爬虫,与搜索引擎爬虫同等对待:豁免 UA 闸,走独立频率闸。
 *
 * 2026-12-26 日志复盘(12-19~12-26):GPTBot(74.7.243.218,OpenAI 公布网段)按 sitemap
 * 把 1.7 万条详情页扫了一遍,17,225 次全是 403;而 Meta(meta-externalagent)、
 * GoogleOther 用「浏览器 UA + (compatible; XxxBot)」形态本来就能过 UA 闸,整库照抓 ——
 * 等于只拦住了守规矩、自报家门的那批。提示词库本就是公开内容,被 AI 搜索引用与被搜索
 * 引擎收录是同一类收益,所以同样只限频、不封。robots.txt 对它们仍是 Allow。
 * 只列得出处明确的大厂;新的无名 bot 仍按闸二处理。
 * 带 -User 后缀的是用户在助手对话里点链接触发的单次抓取(ChatGPT-User / Claude-User /
 * Perplexity-User),不是训练爬虫,同样放行。
 */
const AI_BOT_RE =
  /GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-SearchBot|Claude-User|Claude-Web|anthropic-ai|PerplexityBot|Perplexity-User|meta-externalagent|meta-webindexer|Bytespider|Amazonbot|Applebot-Extended|CCBot/i

/** 已知爬虫(搜索引擎 + AI)的每分钟上限:比真人宽松一档,但仍限制异常高频抓取(超限也只走累进封禁,不永久封) */
const SEARCH_BOT_RATE_PER_MIN = Number(process.env.BOT_GUARD_SEARCH_BOT_RATE_PER_MIN) || 300

/** 是否为声明身份的已知爬虫(搜索引擎 + 主要 AI 搜索/训练爬虫)—— 页面侧 Cookie 闸也据此豁免 */
export function isKnownCrawler(ua: string): boolean {
  if (!ua) return false
  return SEARCH_BOT_RE.test(ua) || AI_BOT_RE.test(ua)
}

/** IPv6 按 /64 归并(同一台机器的临时地址会变),IPv4 原样 */
export function normalizeIp(ip: string): string {
  if (!ip) return '(未知)'
  const clean = ip.replace(/^::ffff:/i, '').trim()
  if (!clean.includes(':')) return clean
  const parts = clean.split(':')
  // 展开形如 2409:8a4c:a452:f040:5dad:4aa0:79a7:ab87 → 取前 4 段
  const head = parts.slice(0, 4).filter(Boolean)
  if (head.length < 4) return clean
  return `${head.join(':')}::/64`
}

function looksLikeBrowser(ua: string): boolean {
  if (!ua) return false
  if (!BROWSER_UA_RE.test(ua)) return false
  if (AUTOMATION_RE.test(ua)) return false
  return true
}

/** UA 摘要写日志用(去掉可能包含的敏感串,截断即可) */
function uaBrief(ua: string): string {
  if (!ua) return '(空)'
  return ua.length > 60 ? `${ua.slice(0, 60)}…` : ua
}

/** 同一 IP 的同一原因 10 分钟最多打一条日志,防被封者刷爆日志 */
const lastLogAt = new Map<string, number>()
function logBlocked(ip: string, reason: string, meta: string): void {
  const key = `${ip}|${reason}`
  const now = Date.now()
  const prev = lastLogAt.get(key) || 0
  if (now - prev < 10 * 60 * 1000) return
  lastLogAt.set(key, now)
  if (lastLogAt.size > 2000) lastLogAt.clear()
  console.warn(`[${new Date().toISOString()}] ⛔ bot-guard ip=${ip} reason=${reason} ${meta}`)
}

/**
 * 写入封禁。
 *
 * - 明确机器特征(脚本 UA、大分页抓取)→ 直接永久封,不给自愈机会
 * - 疑似真人的频率问题(rate / rate_rsc)→ 累进 1h → 24h → 7d → 30d,
 *   宁可让真人多试几次,也不把偶发高频的真实用户长期挡在门外
 */
function ban(ip: string, reason: string, meta: string, permanent = false): void {
  const prev = bans.get(ip)
  const level = Math.min(prev?.level || 0, BAN_LEVELS.length - 1)
  const until = permanent ? PERMANENT_UNTIL : Date.now() + BAN_LEVELS[level]
  bans.set(ip, {
    until,
    level: Math.min(level + 1, BAN_LEVELS.length),
    reason,
    at: prev?.at || Date.now()
  })
  const durationDesc = permanent ? 'permanent' : `${Math.round(BAN_LEVELS[level] / 60000)}min`
  logBlocked(ip, reason, `duration=${durationDesc} level=${level + 1} ${meta}`)
}

/** 惰性清理:频率表超过上限时,把窗口外的条目删掉;封禁表顺带清过期项 */
function pruneHits(now: number): void {
  if (bans.size > MAX_TRACKED) {
    for (const [key, entry] of bans) {
      if (entry.until <= now) bans.delete(key)
    }
  }
  if (hits.size <= MAX_TRACKED) return
  for (const [key, entry] of hits) {
    const last = entry.times[entry.times.length - 1] || 0
    if (now - last > WINDOW_MS) hits.delete(key)
    if (hits.size <= MAX_TRACKED) break
  }
}

/**
 * 计数并按需封禁;返回 true 表示本次请求应被封。
 * @param isPrefetch 是否为浏览器预取/软导航的 RSC 请求(单独走宽阈值,不占正常额度)
 * @param rateLimit 正常请求的每分钟上限
 */
function tally(ip: string, isPrefetch: boolean, rateLimit: number, now: number, meta: string): boolean {
  pruneHits(now)
  let entry = hits.get(ip)
  if (!entry) {
    entry = { times: [], rsc: [] }
    hits.set(ip, entry)
  }
  // 丢弃窗口外的时间戳
  entry.times = entry.times.filter((t) => now - t < WINDOW_MS)
  entry.rsc = entry.rsc.filter((t) => now - t < WINDOW_MS)

  // 预取/软导航:只进 rsc 账本。它们是同一次页面导航的副产物(一页几十个分类链接
  // 会一次性预取几十个),挤占正常额度就会误封真人,所以用独立的宽阈值。
  if (isPrefetch) {
    entry.rsc.push(now)
    if (entry.rsc.length > RSC_RATE_PER_MIN) {
      ban(ip, 'rate_rsc', `rsc=${entry.rsc.length}/${RSC_RATE_PER_MIN}perMin ${meta}`)
      return true
    }
    return false
  }

  entry.times.push(now)

  if (entry.times.length > rateLimit) {
    ban(ip, 'rate', `count=${entry.times.length}/${rateLimit}perMin ${meta}`)
    return true
  }
  return false
}

/** 拦截响应:403 + Retry-After,不透露判定细节 */
function blockResponse(until: number, ip: string): NextResponse {
  // 永久封不给精确 Retry-After(会是天文数字),按 1 天返回让爬虫自己退避
  const retryAfter = isPermanent(until) ? 86400 : Math.max(1, Math.ceil((until - Date.now()) / 1000))
  return NextResponse.json(
    { success: false, code: 403, message: '访问被拒绝' },
    {
      status: 403,
      headers: {
        'Retry-After': String(retryAfter),
        'Cache-Control': 'no-store',
        'X-Blocked-By': `bot-guard:${ip}`
      }
    }
  )
}

export interface GuardOptions {
  /** 路由名,仅用于日志 */
  route: string
  /** 本次请求是否属于大分页(只有 /api/prompts 传 pageSize>50) */
  bigPage?: boolean
  /** 正常请求的每分钟上限,默认 40(API 口径);页面侧传 90,给真人筛选留余量 */
  ratePerMin?: number
}

/**
 * 守卫入口。放行返回 null,拦截返回 403 响应(调用方直接 return)。
 *
 * 用法:
 *   const blocked = guardRequest(request, { route: 'prompts', bigPage })
 *   if (blocked) return blocked
 */
export function guardRequest(request: Request, opts: GuardOptions): NextResponse | null {
  if (GUARD_DISABLED) return null

  const rawIp = clientIp(request)
  const ip = normalizeIp(rawIp)

  // 自家程序通行证
  if (ACCESS_KEY && (request.headers.get('x-freeimg-key') || '').trim() === ACCESS_KEY) return null
  if (ALLOW_IPS.has(rawIp) || ALLOW_IPS.has(ip)) return null

  const now = Date.now()
  const ua = request.headers.get('user-agent') || ''
  const meta = `route=${opts.route} ua="${uaBrief(ua)}"`

  // 闸零:整段拉黑名单。命中直接永久 403。
  // 不写入 bans 表:整段网段会有大量轮换 IP,永久条目只增不减会把内存表撑爆。
  const cidr = inBlockedCidr(ip)
  if (cidr) {
    logBlocked(ip, 'cidr_block', `duration=permanent level=1 cidr=${cidr} ${meta}`)
    return blockResponse(PERMANENT_UNTIL, ip)
  }

  // 已封禁直接拒
  const existing = bans.get(ip)
  if (existing) {
    if (existing.until > now) {
      const untilDesc = isPermanent(existing.until) ? 'permanent' : new Date(existing.until).toISOString()
      logBlocked(ip, 'banned', `until=${untilDesc} ${meta}`)
      return blockResponse(existing.until, ip)
    }
    bans.delete(ip)
  }

  // 闸一:大分页(pageSize>50)。页面自身只用 24 条,会这么调的只有外部程序 ——
  // 单次即永久封,不等频率闸(低频抓取永远撞不到每分钟阈值)。
  if (opts.bigPage) {
    ban(ip, 'bulk_paging', `pageSize>${BULK_PAGE_SIZE} ${meta}`, true)
    return blockResponse(bans.get(ip)!.until, ip)
  }

  // 闸二:UA 不像真实浏览器(空 UA / 脚本 UA / 自动化工具)→ 永久封
  // 已知爬虫(搜索引擎 + AI)豁免:它们同样不满足浏览器 UA 形态,但页面需要被收录、被引用
  // (2026-10 线上实测 Googlebot 被误封;2026-12 GPTBot 全库被 403),这类只走频率闸、不碰 UA 闸。
  //
  // 另:UA 伪装成正常 Chrome、但 Client Hints 漏出 HeadlessChrome 的无头浏览器,直接永久封。
  // 真浏览器任何情况下都不会发 HeadlessChrome;该头缺失不惩罚(EdgeOne/CDN 可能不透传,免误伤)。
  const isKnownBot = isKnownCrawler(ua)
  if (!isKnownBot && /HeadlessChrome/i.test(request.headers.get('sec-ch-ua') || '')) {
    ban(ip, 'headless', meta, true)
    return blockResponse(bans.get(ip)!.until, ip)
  }
  if (!isKnownBot && !looksLikeBrowser(ua)) {
    ban(ip, 'not_browser', meta, true)
    return blockResponse(bans.get(ip)!.until, ip)
  }

  // 闸三/四:频率(疑似真人,累进时长而不是永久封)
  //
  // 浏览器预取/软导航会额外发 RSC 请求,它们是同一次页面导航的副产物 ——
  // 用户打开一次带几十个分类链接的 /prompts 就能产生几十个,按正常额度计数会误封真人
  // (2026-10-26 线上由此误封了 4 个真实设备:荣耀真机、移动 IPv6、日本家宽等)。
  // 这类请求单独走更宽的阈值;UA 闸在上面已经拦掉了脚本。
  //
  // 判定同时看头和 URL 参数:Next 的预取会带 next-router-prefetch / rsc 头与 ?_rsc=xxx,
  // 但内部头在某些链路会被剥掉,URL 参数更可靠。
  const isPrefetch = isPrefetchRequest(request)

  // 已知爬虫(搜索引擎 + AI)用单独额度(默认 300 次/分钟),与真人阈值互不占用
  const rateLimit = isKnownBot ? SEARCH_BOT_RATE_PER_MIN : (opts.ratePerMin || RATE_PER_MIN)
  if (tally(ip, isPrefetch, rateLimit, now, meta)) {
    return blockResponse(bans.get(ip)!.until, ip)
  }

  return null
}

/** 预取/软导航的 RSC 请求(Next 客户端跳转的 fetch,不是页面导航) */
function isPrefetchRequest(request: Request): boolean {
  return (
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('rsc') === '1' ||
    request.url.includes('_rsc=')
  )
}

/** 页面放行 Cookie:真浏览器首次打开 /prompts* 页面时由 JS 写入(1 年),之后直接放行 */
export const GATE_COOKIE = 'fi_gate'

function hasGateCookie(request: Request): boolean {
  const raw = request.headers.get('cookie') || ''
  return new RegExp(`(?:^|;\\s*)${GATE_COOKIE}=1(?:;|$)`).test(raw)
}

/**
 * 静态页面导航的一次性 JS 挑战(Cookie 闸)。
 *
 * 背景(2026-12-30 日志复盘):一个分布式爬虫用 6,700+ 个轮换 IP(住宅代理 + 云主机)
 * 每天抓走约 5,000~8,600 个详情页,UA 伪装成 65 种真实浏览器(随机 Chrome/Edge/360 版本),
 * 连 Sec-Fetch-Mode/Dest、Accept、Accept-Language 都按浏览器模板伪造,甚至伪造
 * google.com / 站内 referer;但它不执行 JS、不带任何 Cookie(ksj 格式实测 has_cookie=0),
 * 也不会请求 /_next/static 资源。原有 UA 闸/频率闸对"单 IP 只抓一页"完全无效。
 *
 * 对策:对 /prompts* 的非已知爬虫请求,要求带本闸自己的持久 Cookie。
 * - 真浏览器:首次访问收到极小的 JS 挑战页(no-store, 不进 CDN 缓存),脚本写 Cookie 后
 *   立刻 reload 拿到正常页面;之后一年内不再触发。SEO/AI 声明爬虫(Googlebot 等)直接放行。
 *   客户端软导航/RSC fetch 首次拿到挑战页会按 content-type 自动回退为整页导航(Next 内置
 *   行为),随即走挑战 → cookie → 正常加载;注意 Next 中间件里 RSC/预取头与 ?_rsc 参数会被
 *   Next 剥掉,所以这里不区分预取请求,一律走同一套挑战(否则会被加 RSC 头绕过拿正文)。
 * - 不执行 JS 的脚本/爬虫:永远拿不到 Cookie,每次只能拿到挑战页(无正文),抓不到提示词内容。
 * - 注意:EdgeOne 已缓存的正页(Cookie 无关)仍会直接给到无 Cookie 请求,
 *   故单页被边缘缓存后的 60 秒内仍可能被抓;新页面/缓存过期后回到本闸。
 * - 局限:Cookie 值写在挑战页脚本里,能执行 JS(或解析挑战页)且保存 Cookie 的爬虫
 *   可自行通过挑战(后续靠行为/频率闸继续兜)。
 */
export function guardPageAccess(request: Request, opts: GuardOptions): NextResponse | null {
  if (GUARD_DISABLED) return null

  const rawIp = clientIp(request)
  const ip = normalizeIp(rawIp)
  if (ACCESS_KEY && (request.headers.get('x-freeimg-key') || '').trim() === ACCESS_KEY) return null
  if (ALLOW_IPS.has(rawIp) || ALLOW_IPS.has(ip)) return null

  const ua = request.headers.get('user-agent') || ''
  if (isKnownCrawler(ua)) return null
  if (hasGateCookie(request)) return null

  const meta = `route=${opts.route} ua="${uaBrief(ua)}"`
  logBlocked(ip, 'gate_challenge', meta)
  // 挑战脚本除写 Cookie 外还做一层自动化指纹判定(2026-12-30 补):
  // - navigator.webdriver === true(Puppeteer/Playwright 默认)直接判定为自动化;
  // - 桌面 Chromium:platform 必须与 UA 声明的系统一致(伪造 UA 不伪造 platform 的必中);
  //   navigator.plugins 为 0(桌面实机 Chromium 至少带内置 PDF 插件,无头环境通常为空)。
  // 未通过就不写 Cookie,始终停在挑战页拿不到正文。真机浏览器不受影响。
  const script =
    `(function(){var ua=navigator.userAgent||'',p=String(navigator.platform||''),` +
    `c=/Chrome\\/|Chromium\\/|Edg\\/|OPR\\//.test(ua),b=false;` +
    `if(navigator.webdriver===true)b=true;` +
    `if(c){if(p==='')b=true;` +
    `if(/Windows NT/.test(ua)&&p.indexOf('Win')!==0)b=true;` +
    `if(/Macintosh|Mac OS X/.test(ua)&&!/Mac|iPad|iPhone|iPod/.test(p))b=true;` +
    `if(/Android/.test(ua)&&!/Linux|Android/.test(p))b=true;` +
    `if(/Linux/.test(ua)&&!/Android/.test(ua)&&!/Linux|X11/.test(p))b=true;` +
    `if(!/Mobile|Android|iPhone|iPad/.test(ua)&&(!navigator.plugins||navigator.plugins.length===0))b=true;}` +
    `if(b){document.body.textContent='请使用正常浏览器访问';return;}` +
    `document.cookie='${GATE_COOKIE}=1; path=/; max-age=31536000; samesite=lax'+(location.protocol==='https:'?'; secure':'');` +
    `if(document.cookie.indexOf('${GATE_COOKIE}=1')>-1)location.reload();` +
    `else document.body.textContent='请允许 Cookie 与 JavaScript 后刷新页面';})();`
  const html =
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="robots" content="noindex">' +
    '<title>加载中…</title></head>' +
    '<body style="margin:0;background:#000;color:#8e8e93;font:14px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh">正在验证浏览器…' +
    '<script>' +
    script +
    '</script></body></html>'
  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Robots-Tag': 'noindex',
      'X-Page-Gate': 'challenge'
    }
  })
}

/** 观测用:当前封禁数量(给健康检查/日志用) */
export function guardStats(): { banned: number; tracked: number } {
  return { banned: bans.size, tracked: hits.size }
}
