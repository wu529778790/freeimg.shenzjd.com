import type { SizeOption } from './types'

// Gitee AI 接口地址
export const API_URL = 'https://ai.gitee.com/v1/images/generations'

// 模型名称
// 2026-12-25：z-image-turbo 在免费体验令牌下返回 403，改用同令牌可用的 FLUX.2-klein-4B
// （约 10~14s 出图、返回 b64_json PNG；接口只支持 width/height，宽高范围 1024~2048，不支持 size）
export const MODEL = 'FLUX.2-klein-4B'

// localStorage 存储 key（history key 沿用旧值，避免老用户历史记录丢失）
export const STORAGE_KEYS = {
  apiKey: 'gitee_ai_api_key',
  history: 'z_image_turbo_history'
}

// 支持的尺寸选项（FLUX.2-klein-4B 要求宽高均在 1024~2048 之间，且为 8 的倍数）
export const SIZE_OPTIONS: SizeOption[] = [
  { label: '3:2', width: 1536, height: 1024, desc: '1536 × 1024 · 默认', group: '基础' },
  { label: '1:1', width: 2048, height: 2048, desc: '2048 × 2048', group: '基础' },
  { label: '4:3', width: 2048, height: 1536, desc: '2048 × 1536', group: '基础' },
  { label: '3:4', width: 1536, height: 2048, desc: '1536 × 2048 · 小红书', group: '基础' },
  { label: '2:3', width: 1360, height: 2048, desc: '1360 × 2048 · 小红书长图', group: '基础' },
  { label: '16:9', width: 2048, height: 1152, desc: '2048 × 1152', group: '基础' },
  { label: '9:16', width: 1152, height: 2048, desc: '1152 × 2048', group: '基础' }
]

// 历史记录最大条数
export const HISTORY_LIMIT = 20