import type { Metadata } from 'next'
import Script from 'next/script'
import Footer from '@/src/components/Footer'
import PageTabs from '@/src/components/PageTabs'
import './globals.css'

export const metadata: Metadata = {
  // canonical 等相对地址以它为基准解析成绝对 URL(缺它时 Next 会告警且 canonical 可能不输出)
  metadataBase: new URL('https://freeimg.shenzjd.com'),
  title: 'FreeImg - 免费 2K 图片生成器',
  description:
    '基于 Gitee AI 的免费 2K 图片生成工具，每天可免费生成 100 张，支持多种尺寸，附 18000+ AI 提示词库。',
  keywords: ['AI 图片生成', '免费图片生成', 'Gitee AI', '2K 图片', '提示词库'],
  // 站点图标放 public/ 且文件名固定:iOS 会直接请求 /apple-touch-icon.png,浏览器兜底请求 /favicon.ico。
  // 不用 app/ 的文件约定 —— 那样 public/ 在 git 里就成了空目录,Dockerfile 的 COPY /app/public 会失败。
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/icon.svg', type: 'image/svg+xml' }
    ],
    apple: '/apple-touch-icon.png'
  },
  openGraph: {
    title: 'FreeImg - 免费 2K 图片生成器',
    description: '白嫖 Gitee AI 的 FLUX.2-klein-4B 模型，每天约 100 张免费体验图片。'
  }
}

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-CN">
      <head>
        {/* 自建 Umami 统计（analytics.shenzjd.com） */}
        <script
          defer
          src="https://analytics.shenzjd.com/script.js"
          data-website-id="e324f750-7b36-4524-8db5-3c3d028e06dc"
          data-domains="freeimg.shenzjd.com"
        />
      </head>
      <body>
        {/* 站点导航（组件内部自动加载 wx-auth-sdk 并静默 init，右上角自带登录头像） */}
        <site-navbar />
        <PageTabs />
        <main>{children}</main>
        <Footer />
        {/* 公众号 + 小程序浮窗 */}
        <Script
          src="https://unpkg.com/@wu529778790/site-navbar@latest/dist/site-navbar.wc.js"
          strategy="afterInteractive"
        />
        <Script
          src="https://unpkg.com/@wu529778790/floating-qr@latest/dist/floating-qr.wc.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  )
}
