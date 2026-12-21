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
  async headers() {
    const htmlCache = [
      {
        key: 'Cache-Control',
        value: 'public, s-maxage=600, stale-while-revalidate=3600'
      }
    ]
    return [
      { source: '/', headers: htmlCache },
      { source: '/hunyuan', headers: htmlCache },
      { source: '/prompts', headers: htmlCache },
      { source: '/prompts/:slug', headers: htmlCache }
    ]
  },
  // 关闭遥测
  // 构建时忽略 ESLint 检查(组件代码从 Vite 迁移而来)
  eslint: {
    ignoreDuringBuilds: true
  },
  // CloudBase Node SDK 含动态依赖,不参与打包,运行时直接 require
  experimental: {
    serverComponentsExternalPackages: ['@cloudbase/node-sdk'],
    // 启用 src/instrumentation.ts:server 启动时过滤「Server Action 不存在」报错刷屏
    instrumentationHook: true
  }
}

export default nextConfig
