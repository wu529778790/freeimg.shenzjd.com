import { unstable_cache } from 'next/cache'
import { getDb } from './turso'
import { rewriteImgUrl } from './cdn'
import type { PromptCategory, PromptItem } from '@/src/types'

/** 数据库行结构 */
interface PromptRow {
  id: number
  title: string
  description: string
  content: string
  translated_content: string
  slug: string
  author: string
  author_link: string
  source_link: string
  source_published_at: string
  media: string
  media_thumbnail: string
  language: string
  category_id: number | null
  category_name: string
  category_slug: string
  category_dimension: string
  featured: number
  views: number
  likes: number
  created_at: string
}

function toCategory(row: PromptRow): PromptCategory | null {
  if (!row.category_id) return null
  return {
    id: row.category_id,
    name: row.category_name,
    slug: row.category_slug,
    dimension: row.category_dimension
  }
}

function rowToPrompt(row: PromptRow): PromptItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    content: row.content,
    translatedContent: row.translated_content,
    slug: row.slug,
    author: row.author,
    authorLink: row.author_link,
    sourceLink: row.source_link,
    sourcePublishedAt: row.source_published_at,
    media: rewriteImgUrl(row.media),
    mediaThumbnail: rewriteImgUrl(row.media_thumbnail),
    language: row.language,
    category: toCategory(row),
    featured: !!row.featured,
    views: row.views,
    likes: row.likes
  }
}

const BASE_COLUMNS =
  'id, title, description, content, translated_content, slug, author, author_link, source_link, source_published_at, media, media_thumbnail, language, category_id, category_name, category_slug, category_dimension, featured, views, likes'

export interface PromptQuery {
  page?: number
  pageSize?: number
  dimension?: string
  categoryId?: number | string
  search?: string
}

/** 单页条数硬上限:100 条约 363KB JSON(实测),爬虫用 pageSize=100 全量翻页会把
 *  Next 的 50MB 进程缓存打满,这里收到 50(Row 层再 clamp 一次,双保险) */
export const PAGE_SIZE_MAX = 50
/** 搜索词最大长度:LIKE 全表扫,超长关键词只增开销不增召回 */
const SEARCH_MAX_LEN = 50

/** 提示词列表查询(分页 + 筛选 + 搜索)。
 *  数据几乎不变,用 unstable_cache 进程内缓存 1 小时,免去每次请求都打 Turso */
export async function getPrompts(query: PromptQuery = {}): Promise<{
  list: PromptItem[]
  total: number
}> {
  // 搜索词不可枚举,进缓存只会把 50MB 池刷爆(线上 9-25~10-26 被刷满过),
  // 因此带 search 的请求直接查库;Turso 单页查询 p50 是 2ms/p90 9ms,扛得住
  if (query.search && query.search.trim()) return queryPrompts(query)
  return getPromptsCached(query)
}

async function queryPrompts(query: PromptQuery): Promise<{
  list: PromptItem[]
  total: number
}> {
  const db = getDb()
  const page = Math.max(1, query.page || 1)
  const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, query.pageSize || 24))

  const where: string[] = []
  const args: (string | number)[] = []

  if (query.dimension && query.dimension !== 'all') {
    where.push('category_dimension = ?')
    args.push(query.dimension)
  }
  if (query.categoryId && query.categoryId !== 'all') {
    where.push('category_id = ?')
    args.push(Number(query.categoryId))
  }
  if (query.search && query.search.trim()) {
    where.push('(title LIKE ? OR description LIKE ? OR translated_content LIKE ? OR content LIKE ?)')
    const kw = `%${query.search.trim().slice(0, SEARCH_MAX_LEN)}%`
    args.push(kw, kw, kw, kw)
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''

  const totalRes = await db.execute(`SELECT COUNT(*) AS cnt FROM prompts ${whereSql}`, args)
  const total = Number(totalRes.rows[0].cnt)

  const offset = (page - 1) * pageSize
  const listRes = await db.execute(
    `SELECT ${BASE_COLUMNS} FROM prompts ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...args, pageSize, offset]
  )

  return {
    list: listRes.rows.map((r) => rowToPrompt(r as unknown as PromptRow)),
    total
  }
}

const getPromptsCached = unstable_cache(queryPrompts, ['prompts-list'], {
  revalidate: 3600,
  tags: ['prompts']
})

/** 首页热门提示词:每个分类取 1 条(featured 优先、views 高优先),共 limit 条 */
export async function getHotPrompts(limit = 8): Promise<PromptItem[]> {
  return getHotPromptsCached(limit)
}

const getHotPromptsCached = unstable_cache(
  async (limit: number) => {
    const db = getDb()
    const res = await db.execute(
      `SELECT * FROM (
        SELECT ${BASE_COLUMNS}, ROW_NUMBER() OVER (
          PARTITION BY COALESCE(category_id, 0) ORDER BY featured DESC, views DESC, id DESC
        ) AS rn
        FROM prompts
      ) WHERE rn = 1 ORDER BY featured DESC, views DESC, id DESC LIMIT ?`,
      [limit]
    )
    return res.rows.map((r) => rowToPrompt(r as unknown as PromptRow))
  },
  ['prompts-hot'],
  { revalidate: 3600, tags: ['prompts'] }
)

/** 分类统计(用于提示词库筛选) */
export interface CategoryInfo {
  id: number
  name: string
  slug: string
  dimension: string
  count: number
}

export async function getCategories(): Promise<CategoryInfo[]> {
  return getCategoriesCached()
}

const getCategoriesCached = unstable_cache(
  async () => {
    const db = getDb()
    const res = await db.execute(
      `SELECT category_id AS id, category_name AS name, category_slug AS slug, category_dimension AS dimension, COUNT(*) AS count
       FROM prompts
       WHERE category_id IS NOT NULL
       GROUP BY category_id, category_name, category_slug, category_dimension
       ORDER BY dimension, id`
    )
    return res.rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      slug: String(r.slug),
      dimension: String(r.dimension),
      count: Number(r.count)
    }))
  },
  ['prompts-categories'],
  { revalidate: 3600, tags: ['prompts'] }
)

/** slug 只允许小写字母/数字/连字符,长度与库内实测(1~108)对齐上限 */
const SLUG_RE = /^[a-z0-9-]{1,120}$/

/** 按 slug 取单条提示词(详情页用);格式非法或不存在返回 null。
 *  库内 slug 有重复(17236 个唯一值对应 17573 行),取 id 最大的一条保证稳定 */
export async function getPromptBySlug(slug: string): Promise<PromptItem | null> {
  if (!SLUG_RE.test(slug)) return null
  return getPromptBySlugCached(slug)
}

const getPromptBySlugCached = unstable_cache(
  async (slug: string): Promise<PromptItem | null> => {
    const db = getDb()
    const res = await db.execute(
      `SELECT ${BASE_COLUMNS} FROM prompts WHERE slug = ? ORDER BY id DESC LIMIT 1`,
      [slug]
    )
    return res.rows[0] ? rowToPrompt(res.rows[0] as unknown as PromptRow) : null
  },
  ['prompt-detail'],
  { revalidate: 3600, tags: ['prompts'] }
)

/** 全部详情页 slug(sitemap 用),去重;整表只有 1.7 万条,缓存 24 小时 */
export async function getAllPromptSlugs(): Promise<string[]> {
  return getAllPromptSlugsCached()
}

const getAllPromptSlugsCached = unstable_cache(
  async (): Promise<string[]> => {
    const db = getDb()
    const res = await db.execute(
      `SELECT DISTINCT slug FROM prompts WHERE slug IS NOT NULL AND slug != ''`
    )
    return res.rows
      .map((r) => String(r.slug))
      .filter((s) => SLUG_RE.test(s))
  },
  ['prompts-slugs'],
  { revalidate: 86400, tags: ['prompts'] }
)
