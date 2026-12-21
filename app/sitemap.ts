import type { MetadataRoute } from 'next'

const SITE = 'https://freeimg.shenzjd.com'

// 只收录无查询参数的主页面(主列表 /prompts 与静态页);
// 任何带 ?category= / ?page= / ?dimension= / ?search= 的变体都进 sitemap,
// 它们统一 canonical 到 /prompts 且 noindex(见 app/prompts/page.tsx 的 generateMetadata)。
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE}/`,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE}/prompts`,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${SITE}/hunyuan`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ]
}
