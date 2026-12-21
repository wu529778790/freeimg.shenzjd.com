import type { Metadata } from 'next'
import Link from 'next/link'
import PromptCards from '@/src/components/PromptCards'
import { getCategories, getPrompts } from '@/lib/prompts'
import '../prompts.css'

// 动态渲染:筛选/搜索/分页依赖 URL 参数,实时查 Turso
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 24

// 筛选/分页/搜索参数:带任意一个即视为「查询变体」,不作为独立页面被索引
const VARIANT_PARAMS = ['category', 'page', 'dimension', 'search'] as const

// 带查询参数的变体统一 canonical 到无参数主列表页,并 noindex
// (GSC 把 /prompts?category=N&page=N 这类组合判为重复网页;主列表 /prompts 保持可索引)
export function generateMetadata({ searchParams }: PageProps): Metadata {
  const hasVariantParam = VARIANT_PARAMS.some((key) => {
    const value = searchParams[key]
    return typeof value === 'string' ? value !== '' : Array.isArray(value) && value.length > 0
  })
  if (!hasVariantParam) return {}
  return {
    alternates: { canonical: '/prompts' },
    robots: { index: false, follow: true },
  }
}

// 分类维度分组(作为左侧标题)
const DIMENSIONS = [
  { key: 'useCases', label: '用途' },
  { key: 'styles', label: '风格' },
  { key: 'subjects', label: '主体' }
]

interface PageProps {
  searchParams: { [key: string]: string | string[] | undefined }
}

export default async function PromptsPage({ searchParams }: PageProps) {
  const dimension =
    typeof searchParams.dimension === 'string' ? searchParams.dimension : 'all'
  const category =
    typeof searchParams.category === 'string' ? searchParams.category : 'all'
  const search = typeof searchParams.search === 'string' ? searchParams.search : ''
  const page = Math.max(1, Number(searchParams.page) || 1)

  const [result, categories] = await Promise.all([
    getPrompts({ page, pageSize: PAGE_SIZE, dimension, categoryId: category, search }),
    getCategories()
  ])

  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE))

  // 基于当前筛选条件构造链接 URL(支持局部覆盖参数)
  const buildUrl = (params: Record<string, string | number | null | undefined>) => {
    const sp = new URLSearchParams()
    if (dimension !== 'all') sp.set('dimension', dimension)
    if (category !== 'all') sp.set('category', category)
    if (search) sp.set('search', search)
    for (const [key, value] of Object.entries(params)) {
      if (value === null || value === undefined || value === '') sp.delete(key)
      else sp.set(key, String(value))
    }
    const qs = sp.toString()
    return `/prompts${qs ? `?${qs}` : ''}`
  }

  return (
    <div className="prompts-page">
      <div className="container">
        <div className="prompts-header">
          <h1>AI 提示词库</h1>
        </div>

        {/* 搜索框(GET 表单,提交后重置筛选) */}
        <form action="/prompts" method="get" className="prompts-search">
          <input
            type="text"
            name="search"
            className="input"
            placeholder="搜索提示词，如：人像、海报、赛博朋克…"
            defaultValue={search}
          />
        </form>

        {/* 分类筛选:左侧维度标题,右侧平铺分类(再次点击已选分类可取消筛选) */}
        <div className="prompts-categories">
          {DIMENSIONS.map((d) => {
            const groupCategories = categories.filter((c) => c.dimension === d.key)
            if (groupCategories.length === 0) return null
            return (
              <div key={d.key} className="category-group">
                <span className="category-group-label">{d.label}</span>
                <div className="category-group-chips">
                  {groupCategories.map((c) => {
                    const active = String(category) === String(c.id)
                    return (
                      <Link
                        key={c.id}
                        // 关闭预取:本页是 force-dynamic,prefetch 会让每个分类链接都触发一次
                        // 完整 SSR + Turso 查询(一页几十个分类 = 几十次白烧),且这些预取请求
                        // 会把访问守卫的「每分钟请求数」刷满(2026-10-26 线上误封了 4 个真实设备)
                        prefetch={false}
                        href={active ? buildUrl({ category: null, page: null }) : buildUrl({ category: c.id, page: null })}
                        className={`filter-chip ${active ? 'active' : ''}`}
                      >
                        {c.name}
                        <span className="chip-count">{c.count}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {/* 结果统计 */}
        <div className="prompts-count">
          共 {result.total.toLocaleString()} 条提示词
          {search && <span>（搜索“{search}”）</span>}
        </div>

        {/* 提示词网格 */}
        {result.list.length === 0 ? (
          <div className="prompts-empty">没有找到匹配的提示词，换个关键词试试</div>
        ) : (
          <PromptCards prompts={result.list} useTarget="/hunyuan" />
        )}

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="prompts-pagination">
            {page > 1 && (
              <Link prefetch={false} href={buildUrl({ page: page - 1 })} className="btn btn-ghost">
                ← 上一页
              </Link>
            )}
            <span className="pagination-info">
              {page} / {totalPages}
            </span>
            {page < totalPages && (
              <Link prefetch={false} href={buildUrl({ page: page + 1 })} className="btn btn-ghost">
                下一页 →
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
