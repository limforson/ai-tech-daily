/** 前后端共享的数据类型 */

export type Topic = 'model' | 'product' | 'startup' | 'hardware' | 'opinion' | 'other'

export interface Item {
  id: string
  sourceId: string
  title: string
  url: string
  /** ISO 8601 */
  publishedAt: string
  /** 一句话摘要，可能为空 */
  summary: string
  topic: Topic
}

export type SourceState = 'pending' | 'fetching' | 'ok' | 'stale' | 'failed'

export interface SourceInfo {
  id: string
  name: string
  lang: 'zh' | 'en'
  /** 来源首页 */
  home: string
  weight: number
  state: SourceState
  lastAttemptAt: string | null
  lastSuccessAt: string | null
  itemCount: number
  error: string | null
  durationMs: number | null
}

export interface FeedState {
  /** 内容或来源状态发生变化的时间 */
  updatedAt: string | null
  /** 自动抓取间隔（分钟），仅用于展示 */
  refreshMinutes: number
  refreshing: boolean
  items: Item[]
  sources: SourceInfo[]
}

/** config/sources.json 的结构 */
export interface SourceConfig {
  id: string
  name: string
  lang: 'zh' | 'en'
  /** 通用订阅、网页列表或指定平台的公开榜单。 */
  type: 'rss' | 'html' | 'zhihu' | 'juejin'
  url: string
  home: string
  /** 编辑权重 1-3：数值越高越容易被选为头条/要闻 */
  weight: number
  /** 话题倾向提示，参与话题分类打分 */
  topic?: Topic
  /** 最多保留的条数 */
  maxItems?: number
  /** 去掉摘要开头的模板文字（正则） */
  summaryStrip?: string
  /** Hacker News：摘要改写为分数与评论数 */
  hackerNews?: boolean
  /** type=html 时：文章链接的路径前缀 */
  linkPrefix?: string
  /** 来源把本地时间标成了 GMT 时，用它校正（InfoQ 中文：8） */
  timeShiftHours?: number
}
