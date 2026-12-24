import type { FeedState, Item } from '../../shared/types'

export interface Boot {
  state: FeedState
  serverTime: string
}

export type PollResponse = { changed: false; refreshing: boolean; serverTime: string } | { changed: true; state: FeedState; serverTime: string }

export interface Prefs {
  theme: 'light' | 'dark'
  readIds: string[]
  savedIds: string[]
  /** 上次打开时已经存在的资讯 id，用来判断"新" */
  seenIds: string[]
  visited: boolean
  lastVisitAt: string | null
}

export const TOPIC_LABELS: Record<Item['topic'], string> = {
  model: 'AI 模型',
  product: '产品',
  startup: '创业',
  hardware: '硬件',
  opinion: '观点',
  other: '其他',
}

export const TOPIC_ORDER: Item['topic'][] = ['model', 'product', 'startup', 'hardware', 'opinion', 'other']

export const STATE_LABELS = { ok: '正常', stale: '缓存', failed: '失败', pending: '等待', fetching: '抓取中' } as const
