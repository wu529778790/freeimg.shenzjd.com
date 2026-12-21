import type { MetadataRoute } from 'next'
import { getAllPromptSlugs } from '@/lib/prompts'

const SITE = 'https://freeimg.shenzjd.com'

// 主页面 + 全部提示词详情页(/prompts/<slug>)。
// 带 ?category= / ?page= / ?dimension= / ?search= 的列表变体不进 sitemap,
// 它们统一 canonical 到 /prompts 且 noindex(见 app/prompts/page.tsx 的 generateMetadata)。
//
// force-dynamic:不在构建期预渲染(构建环境没有 Turso 凭据,预渲染只会固化空列表);
// 每次请求走 getAllPromptSlugs 的 unstable_cache(24 小时),17k 条 slug 只查一次库。
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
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

  try {
    const slugs = await getAllPromptSlugs()
    const detail: MetadataRoute.Sitemap = slugs.map((slug) => ({
      url: `${SITE}/prompts/${encodeURIComponent(slug)}`,
      changeFrequency: 'weekly',
      priority: 0.6,
    }))
    return [...base, ...detail]
  } catch (error) {
    // 数据库不可用时至少保住主页面,不让整个 sitemap 500
    console.error('[sitemap] 查询提示词 slug 失败,仅返回主页面:', error)
    return base
  }
}
