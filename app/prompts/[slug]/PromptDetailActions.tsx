'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface PromptDetailActionsProps {
  id: number
  translatedContent: string
  content: string
}

export default function PromptDetailActions({ translatedContent, content }: PromptDetailActionsProps) {
  const router = useRouter()
  const [copied, setCopied] = useState(false)

  const text = translatedContent || content

  // 与列表卡片一致:写入 sessionStorage 后跳到对应生成器读取
  const handleUse = (target: string) => {
    sessionStorage.setItem('pending_prompt', text)
    router.push(target)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="prompt-detail-actions">
      <button
        className="btn btn-primary prompt-btn"
        onClick={() => handleUse('/')}
        title="去 Z-Image-Turbo 生成器使用该提示词（Gitee AI，需自带 Key）"
      >
        🎨 Z-Image 生成
      </button>
      <button
        className="btn btn-success prompt-btn"
        onClick={() => handleUse('/hunyuan')}
        title="去混元生成器使用该提示词"
      >
        ✨ 混元生成
      </button>
      <button
        className="btn btn-ghost prompt-btn prompt-detail-copy"
        onClick={handleCopy}
        title="复制提示词"
      >
        {copied ? '✓ 已复制' : '📋 复制提示词'}
      </button>
    </div>
  )
}
