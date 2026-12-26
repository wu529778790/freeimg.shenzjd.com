/** @type {import('next').NextConfig} */
const nextConfig = {
  // standalone 模式:输出可独立运行的服务(用于 Docker 部署)
  output: 'standalone',
  // 进程内 data cache 上限,默认 50MB。实测一页 50 条提示词约 181KB JSON,
  // 18190 条 = 364 页;这台是小内存服务器(上面还跑着十几个容器),收到 8MB,
  // 重复请求的命中率靠边缘/CDN 头去挡,不靠吃服务器内存。
  cacheMaxMemorySize: 8 * 1024 * 1024,
  // 页面内容公开且几乎不变,让 EdgeOne 等 CDN 缓存 HTML:
  // s-maxage 内 CDN 直接命中;过期后 stale-while-revalidate 先返回旧页再回源刷新
  // /prompts/:slug 是 1.7 万条详情页,单个页面叠加 SSR 成本高,同样交给 CDN；
  // 注意该规则也会命中不存在的 slug 的 404 响应(缓存 10 分钟),slug 由库内固定数据生成,
  // 不存在基本不会变成存在,可接受。
  // 代价:每次部署后最多 10 分钟内,边缘仍可能返回引用了旧 chunk 的旧 HTML —— 旧 chunk 若还在
  // 边缘缓存里就照常可用,不在的就是 404(页面停在未水合状态,刷新即恢复)。本站流量以爬虫为主、
  // 真人极少,先接受这个窗口;要彻底消除得在部署后调 EdgeOne 的缓存刷新 API。
  // 另外:RSC 载荷(软导航/预取,URL 带 ?_rsc=)不能进共享缓存 —— 同一个 URL 带不带
  // Next-Router-Prefetch 头返回的内容不同(线上实测 7KB vs 88KB),CDN 若不按 Vary 区分,
  // 会把预取的半截载荷发给真正的导航。下面单独给带 ?_rsc= 的请求返回 no-store;
  // OpenResty 反代对同类请求另有一层 no-cache 兜底(见 README 部署一节)。
  async headers() {
    const htmlCache = [
      {
        key: 'Cache-Control',
        value: 'public, s-maxage=600, stale-while-revalidate=3600'
      }
    ]
    // 站点图标放 public/,文件名固定、没有 hash:给一周缓存,别让每次开页都回源确认一遍;要换图标时在 EdgeOne 刷新
    const iconCache = [
      {
        key: 'Cache-Control',
        value: 'public, max-age=604800'
      }
    ]
    const rscNoStore = [
      {
        key: 'Cache-Control',
        value: 'no-store'
      }
    ]
    // 同一路径命中多条规则时,同名响应头以后面的为准,所以带 ?_rsc= 的三条必须排在 htmlCache 之后
    return [
      { source: '/', headers: htmlCache },
      { source: '/prompts', headers: htmlCache },
      { source: '/prompts/:slug', headers: htmlCache },
      { source: '/', has: [{ type: 'query', key: '_rsc' }], headers: rscNoStore },
      { source: '/prompts', has: [{ type: 'query', key: '_rsc' }], headers: rscNoStore },
      { source: '/prompts/:slug', has: [{ type: 'query', key: '_rsc' }], headers: rscNoStore },
      { source: '/favicon.ico', headers: iconCache },
      { source: '/icon.svg', headers: iconCache },
      { source: '/apple-touch-icon.png', headers: iconCache }
    ]
  },
  async redirects() {
    return [
      // 混元生图页 2026-12-25 已下线(功能并进首页的 FLUX.2 生图)。旧链接、搜索结果和
      // 旧页签的预取还会打过来(下线后一周内 20 次 404),统一 308 到首页。
      { source: '/hunyuan', destination: '/', permanent: true }
    ]
  },
  // 关闭遥测
  // 构建时忽略 ESLint 检查(组件代码从 Vite 迁移而来)
  eslint: {
    ignoreDuringBuilds: true
  },
  experimental: {
    // 启用 src/instrumentation.ts:server 启动时过滤「Server Action 不存在」报错刷屏
    instrumentationHook: true
  }
}

export default nextConfig
