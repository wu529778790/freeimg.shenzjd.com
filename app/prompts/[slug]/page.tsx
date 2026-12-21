import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPromptBySlug } from '@/lib/prompts'
import PromptDetailActions from './PromptDetailActions'
import './prompt-detail.css'

// 详情页实时查库(slug 不可枚举,且 1.7 万条不适合构建期预渲染),
// 单条查询走 unstable_cache 1 小时,命中后不打 Turso
export const dynamic = 'force-dynamic'

interface PageProps {
  params: { slug: string }
}

function resolveSlug(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const slug = resolveSlug(params.slug)
  const prompt = await getPromptBySlug(slug)

  if (!prompt) {
    return {
      title: '提示词不存在 - FreeImg',
      robots: { index: false, follow: false }
    }
  }

  const description =
    prompt.description?.trim() ||
    (prompt.translatedContent || prompt.content || '').replace(/\s+/g, ' ').trim().slice(0, 120)

  const image = prompt.media || prompt.mediaThumbnail
  const title = `${prompt.title} - AI 提示词 - FreeImg`

  const keywords = [
    prompt.title,
    prompt.category?.name,
    'AI 提示词',
    '提示词',
    'Prompt',
    'AI 绘画'
  ].filter((v): v is string => Boolean(v))

  return {
    title,
    description,
    keywords,
    alternates: { canonical: `/prompts/${prompt.slug}` },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      type: 'article',
      url: `/prompts/${prompt.slug}`,
      images: image ? [image] : undefined
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: image ? [image] : undefined
    }
  }
}

export default async function PromptDetailPage({ params }: PageProps) {
  const slug = resolveSlug(params.slug)
  const prompt = await getPromptBySlug(slug)

  if (!prompt) notFound()

  const hasTranslated = Boolean(prompt.translatedContent?.trim())
  const hasOriginal = Boolean(prompt.content?.trim())
  const image = prompt.media || prompt.mediaThumbnail

  return (
    <div className="prompt-detail-page">
      <div className="container">
        <div className="prompt-detail-back">
          <Link href="/prompts" prefetch={false}>
            ← 返回提示词库
          </Link>
        </div>

        <article className="prompt-detail">
          <header className="prompt-detail-header">
            <div className="prompt-detail-tags">
              {prompt.category && (
                <Link
                  className="prompt-detail-tag"
                  href={`/prompts?dimension=${encodeURIComponent(prompt.category.dimension)}&category=${prompt.category.id}`}
                  prefetch={false}
                >
                  {prompt.category.name}
                </Link>
              )}
              {prompt.featured && <span className="prompt-detail-featured">精选</span>}
            </div>
            <h1>{prompt.title}</h1>
            {prompt.description && <p className="prompt-detail-desc">{prompt.description}</p>}
            <div className="prompt-detail-meta">
              {prompt.author && (
                <span>
                  {prompt.authorLink ? (
                    <a href={prompt.authorLink} target="_blank" rel="noopener noreferrer nofollow">
                      @{prompt.author}
                    </a>
                  ) : (
                    `@${prompt.author}`
                  )}
                </span>
              )}
              {prompt.sourceLink && (
                <span>
                  <a href={prompt.sourceLink} target="_blank" rel="noopener noreferrer nofollow">
                    来源链接
                  </a>
                </span>
              )}
              {typeof prompt.views === 'number' && <span>👁 {prompt.views}</span>}
              {typeof prompt.likes === 'number' && <span>❤ {prompt.likes}</span>}
              {prompt.language && <span>语言：{prompt.language}</span>}
            </div>
          </header>

          {image && (
            <div className="prompt-detail-media">
              <img src={image} alt={prompt.title} />
            </div>
          )}

          {hasTranslated && (
            <section className="prompt-detail-block">
              <h2>中文提示词</h2>
              <pre className="prompt-detail-content">{prompt.translatedContent}</pre>
            </section>
          )}

          {hasOriginal && (
            <section className="prompt-detail-block">
              <h2>{hasTranslated ? '英文原版提示词' : '提示词'}</h2>
              <pre className="prompt-detail-content">{prompt.content}</pre>
            </section>
          )}

          <PromptDetailActions
            id={prompt.id}
            translatedContent={prompt.translatedContent}
            content={prompt.content}
          />
        </article>
      </div>
    </div>
  )
}
