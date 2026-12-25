import { isRelevant } from './relevance.js'
import { Articles } from './articles.js'
import fs from 'node:fs'
import path from 'node:path'
import type { FeedState, Item, SourceConfig, SourceInfo, SourceState } from '../shared/types.js'
import { FetchError, fetchSource } from './feed.js'
import type { Settings } from './config.js'

interface Entry {
  items: Item[]
  lastAttemptAt: string | null
  lastSuccessAt: string | null
  error: string | null
  durationMs: number | null
}

interface CacheFile {
  version: 1
  updatedAt: string | null
  entries: Record<string, Entry>
}

const CONCURRENCY = 4
const EMPTY_ENTRY: Entry = { items: [], lastAttemptAt: null, lastSuccessAt: null, error: null, durationMs: null }

/** 负责抓取调度、磁盘缓存和对外状态 */
export class Store {
  /** 与当前资讯列表对应的正文队列。 */
  readonly articles: Articles
  private readonly settings: Settings
  private readonly sources: SourceConfig[]
  private entries = new Map<string, Entry>()
  private fetching = new Set<string>()
  private updatedAt: string | null = null
  private timer: NodeJS.Timeout | null = null
  private writeTimer: NodeJS.Timeout | null = null
  private loopRunning = false

  constructor(settings: Settings, sources: SourceConfig[]) {
    this.settings = settings
    this.sources = sources
    this.articles = new Articles(settings.dataDir)
    this.load()
  }

  private get cachePath() {
    return path.join(this.settings.dataDir, 'cache.json')
  }

  private load() {
    try {
      const file = JSON.parse(fs.readFileSync(this.cachePath, 'utf8')) as CacheFile
      if (file.version !== 1 || !file.entries) return
      for (const source of this.sources) {
        const entry = file.entries[source.id]
        if (!entry?.items?.length) continue
        // 防止升级后网络异常时重新展示旧榜单中不符合条件的内容。
        const items = entry.items.filter(item => isRelevant(source.type, item.title))
        if (items.length !== entry.items.length) this.updatedAt = new Date().toISOString()
        this.entries.set(source.id, { ...EMPTY_ENTRY, ...entry, items })
      }
      this.updatedAt ??= file.updatedAt ?? null
    } catch {
      // 没有缓存或缓存损坏都按首次启动处理
    }
  }

  private touch() {
    this.updatedAt = new Date().toISOString()
    if (this.writeTimer) clearTimeout(this.writeTimer)
    this.writeTimer = setTimeout(() => this.persist(), 300)
  }

  persist() {
    if (this.writeTimer) {
      clearTimeout(this.writeTimer)
      this.writeTimer = null
    }
    const file: CacheFile = {
      version: 1,
      updatedAt: this.updatedAt,
      entries: Object.fromEntries(this.entries),
    }
    try {
      fs.mkdirSync(this.settings.dataDir, { recursive: true })
      const tmp = `${this.cachePath}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(file))
      fs.renameSync(tmp, this.cachePath)
    } catch (err) {
      console.error(`[cache] 写入失败：${(err as Error).message}`)
    }
  }

  getState(): FeedState {
    const items: Item[] = []
    for (const source of this.sources) items.push(...(this.entries.get(source.id)?.items ?? []))
    items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    return {
      updatedAt: this.updatedAt,
      refreshMinutes: this.settings.refreshMinutes,
      refreshing: this.fetching.size > 0,
      items,
      sources: this.sources.map((source) => this.describe(source)),
    }
  }

  private describe(source: SourceConfig): SourceInfo {
    const entry = this.entries.get(source.id) ?? EMPTY_ENTRY
    let state: SourceState = 'ok'
    if (this.fetching.has(source.id)) state = 'fetching'
    else if (!entry.lastAttemptAt) state = 'pending'
    else if (entry.error) state = entry.lastSuccessAt ? 'stale' : 'failed'
    return {
      id: source.id,
      name: source.name,
      lang: source.lang,
      home: source.home,
      weight: source.weight,
      state,
      lastAttemptAt: entry.lastAttemptAt,
      lastSuccessAt: entry.lastSuccessAt,
      itemCount: entry.items.length,
      error: entry.error,
      durationMs: entry.durationMs,
    }
  }

  start() {
    void this.refreshAll(false)
    this.timer = setInterval(() => void this.refreshAll(false), Math.max(1, this.settings.refreshMinutes) * 60 * 1000)
    this.timer.unref?.()
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.persist()
  }

  /** 刷新所有来源；force=false 时只抓取超过刷新间隔的来源；静态构建传入第二个参数 false 自行导出正文 */
  async refreshAll(force: boolean, scheduleArticles = true): Promise<void> {
    if (this.loopRunning) return
    this.loopRunning = true
    try {
      const interval = Math.max(1, this.settings.refreshMinutes) * 60 * 1000
      const due = this.sources.filter((source) => {
        if (this.fetching.has(source.id)) return false
        const last = this.entries.get(source.id)?.lastAttemptAt
        return force || !last || Date.now() - new Date(last).getTime() >= interval
      })
      const queue = [...due]
      const worker = async () => {
        while (queue.length) {
          const source = queue.shift()
          if (source) await this.refreshSource(source)
        }
      }
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker))
    } finally {
      this.loopRunning = false
      if (scheduleArticles) this.articles.schedule(this.getState().items)
    }
  }

  private async refreshSource(source: SourceConfig): Promise<void> {
    const previous = new Map((this.entries.get(source.id)?.items ?? []).map((item) => [item.id, item]))
    const started = Date.now()
    this.fetching.add(source.id)
    this.touch()
    try {
      const items = await fetchSource(source, {
        timeoutMs: this.settings.timeoutMs,
        proxyUrl: this.settings.proxyUrl,
        previous,
        feeds: this.articles.feeds,
      })
      this.entries.set(source.id, {
        items,
        lastAttemptAt: new Date().toISOString(),
        lastSuccessAt: new Date().toISOString(),
        error: null,
        durationMs: Date.now() - started,
      })
      console.log(`[feed] ${source.name}: ${items.length} 条 (${Date.now() - started}ms)`)
    } catch (err) {
      const message = err instanceof FetchError ? describeError(err) : `未知错误：${(err as Error)?.message}`
      const entry = this.entries.get(source.id) ?? { ...EMPTY_ENTRY }
      this.entries.set(source.id, {
        ...entry,
        lastAttemptAt: new Date().toISOString(),
        error: message,
        durationMs: Date.now() - started,
      })
      console.warn(`[feed] ${source.name}: 抓取失败（${message}）${entry.items.length ? '，沿用缓存' : ''}`)
    } finally {
      this.fetching.delete(source.id)
      this.touch()
    }
  }
}

function describeError(err: FetchError): string {
  switch (err.kind) {
    case 'network':
      return err.message === 'timeout' ? '连接超时' : `网络错误 ${err.message}`.trim()
    case 'http':
      return `站点返回 ${err.message}`
    case 'parse':
      return '内容解析失败'
    case 'empty':
      return '没有解析到条目'
  }
}
