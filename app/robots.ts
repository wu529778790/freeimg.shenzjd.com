import type { MetadataRoute } from 'next'

const SITE = 'https://freeimg.shenzjd.com'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        // 页面可抓;/api/* 是 JSON 接口与生图入口,对爬虫无价值且会被 bot-guard 判成脚本
        allow: '/',
        disallow: ['/api/'],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  }
}
