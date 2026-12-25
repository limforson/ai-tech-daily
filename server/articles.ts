import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Item } from '../shared/types.js'
import { extract, readPage } from './reader.js'

/** 以文章标识生成固定文件名，避免把网址直接当成路径。 */
function key(id: string) {
  return createHash('sha256').update(id).digest('hex') + '.json'
}

/** 只保留当前列表的任务。前台请求提到队首，后台单线程间隔两秒处理。 */
export class Articles {
  /** 等待处理的文章，按 ID 去重。 */
  private pending = new Map<string, Item>()
  /** 已打开的文章优先处理。 */
  private urgent = new Set<string>()
  /** 正在处理的任务，避免重复抓取。 */
  private active = ''
  /** 正文文件夹，独立于列表缓存。 */
  private dir: string
  /** 订阅源提供的正文，仅在服务端使用。 */
  readonly feeds = new Map<string, string>()
  /** 后台调度定时器。 */
  private timer?: NodeJS.Timeout

  constructor(dataDir: string) {
    this.dir = path.join(dataDir, 'articles')
    fs.mkdirSync(this.dir, { recursive: true })
  }

  /** 读取有效缓存，失败结果短期保存，避免反复请求受限页面。 */
  private cached(id: string): string | undefined {
    try {
      const result = JSON.parse(fs.readFileSync(path.join(this.dir, key(id)), 'utf8'))
      // 来源后来提供完整正文时，允许立即替换之前的失败记录。
      if (!result.html && this.feeds.has(id) && !result.hadFeed) return undefined
      if (typeof result.html === 'string' && result.expires > Date.now()) return result.html
    } catch { /* 缓存不存在或损坏时重新排队 */ }
  }

  /** 首页加载及每轮聚合结束后调用，移除过期任务。 */
  schedule(items: Item[]) {
    const ids = new Set(items.map(item => item.id))
    for (const id of this.feeds.keys()) if (!ids.has(id)) this.feeds.delete(id)
    for (const id of this.urgent) if (!ids.has(id)) this.urgent.delete(id)
    // 仅清理本模块生成、已离开当前列表且超过一天的文件。
    const keep = new Set(items.map(item => key(item.id)))
    try {
      for (const file of fs.readdirSync(this.dir)) {
        if (!/^[a-f0-9]{64}\.json$/.test(file) || keep.has(file)) continue
        const target = path.join(this.dir, file)
        if (fs.statSync(target).mtimeMs < Date.now() - 86400000) fs.unlinkSync(target)
      }
    } catch (error) {
      console.warn('[正文] 缓存清理失败', error)
    }
    this.pending.clear()
    for (const item of items) {
      if (item.id !== this.active && this.cached(item.id) === undefined) this.pending.set(item.id, item)
    }
    if (!this.timer && !this.active) void this.next()
  }

  /** 详情页请求命中缓存直接返回，未命中则提升优先级并让客户端轮询。 */
  open(item: Item) {
    const html = this.cached(item.id)
    if (html === undefined && this.active !== item.id) {
      this.pending.set(item.id, item)
      this.urgent.add(item.id)
      if (!this.timer && !this.active) void this.next()
    }
    return html
  }

  /** 先检查订阅正文，缺失或截断时才访问文章页。 */
  private async next() {
    this.timer = undefined
    const id = this.urgent.values().next().value ?? this.pending.keys().next().value
    if (!id) return
    const item = this.pending.get(id)!
    this.urgent.delete(id)
    this.pending.delete(id)
    this.active = id
    let html = ''
    try {
      const feed = this.feeds.get(id) || ''
      if (!/禁止转载|不得转载|付费阅读|登录后阅读/.test(feed + item.summary)) {
        html = extract(feed, item.url, true) || await readPage(item.url)
      }
    } catch { /* 网络异常或页面解析失败时保留摘要 */ }
    try {
      const expires = Date.now() + (html ? 86400000 : 1800000)
      const file = path.join(this.dir, key(id))
      fs.writeFileSync(file + '.tmp', JSON.stringify({ html, expires, hadFeed: this.feeds.has(id) }))
      fs.renameSync(file + '.tmp', file)
    } catch (error) {
      console.warn('[正文] 缓存写入失败', error)
    }
    this.active = ''
    this.timer = setTimeout(() => void this.next(), 2000)
    this.timer.unref()
  }
}
