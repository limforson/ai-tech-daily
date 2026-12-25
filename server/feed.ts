import { isRelevant } from './relevance.js'
import { ProxyAgent, fetch, type Dispatcher } from 'undici'
import { XMLParser } from 'fast-xml-parser'
import type { Item, SourceConfig } from '../shared/types.js'
import { classifyTopic } from './topics.js'
import { cleanUrl, collapse, decodeEntities, sanitizeXml, toText, truncate } from './text.js'

export class FetchError extends Error {
  kind: 'network' | 'http' | 'parse' | 'empty'
  constructor(kind: FetchError['kind'], message: string) {
    super(message)
    this.kind = kind
  }
}

export interface FetchOptions {
  /** 独立保存订阅正文，避免随首页接口下发。 */
  feeds: Map<string, string>
  timeoutMs: number
  proxyUrl: string
  /** 上一次抓到的条目，用于给没有日期的条目沿用旧时间 */
  previous: Map<string, Item>
}

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

/** 直接连接失败的来源，下次优先走代理 */
const preferProxy = new Set<string>()

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  htmlEntities: true,
  isArray: (name) => name === 'item' || name === 'entry',
})

type Json = Record<string, unknown>

function textOf(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(textOf).join(' ')
  if (typeof value === 'object') {
    const obj = value as Json
    return textOf(obj['#text'] ?? obj['#cdata'] ?? '')
  }
  return ''
}

function decodeBody(buffer: Buffer, contentType: string | null): string {
  const head = buffer.subarray(0, 300).toString('latin1')
  const declared =
    /charset=([\w-]+)/i.exec(contentType ?? '')?.[1] ?? /encoding=["']([\w-]+)/i.exec(head)?.[1]
  const label = (declared || 'utf-8').toLowerCase().replace(/^gb2312$/, 'gb18030')
  try {
    return new TextDecoder(label).decode(buffer)
  } catch {
    return buffer.toString('utf8')
  }
}

async function download(url: string, sourceId: string, options: FetchOptions): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs)
  let dispatcher: Dispatcher | undefined

  const attempt = async (viaProxy: boolean) => {
    dispatcher = viaProxy && options.proxyUrl ? new ProxyAgent(options.proxyUrl) : undefined
    const res = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/rss+xml, application/atom+xml, application/xml, text/html;q=0.9, */*;q=0.8' },
      signal: controller.signal,
      redirect: 'follow',
      ...(dispatcher ? { dispatcher } : {}),
    })
    if (!res.ok) throw new FetchError('http', `HTTP ${res.status}`)
    return decodeBody(Buffer.from(await res.arrayBuffer()), res.headers.get('content-type'))
  }

  try {
    const tryProxyFirst = preferProxy.has(sourceId) && !!options.proxyUrl
    try {
      return await attempt(tryProxyFirst)
    } catch (err) {
      const kind = err instanceof FetchError ? err.kind : 'network'
      const status = err instanceof FetchError ? err.message : ''
      const retryable = kind === 'network' || /^HTTP (403|429|5\d\d)$/.test(status)
      if (tryProxyFirst || !options.proxyUrl || !retryable) throw err
      const body = await attempt(true)
      preferProxy.add(sourceId)
      return body
    }
  } catch (err) {
    if (err instanceof FetchError) throw err
    const reason = (err as Error)?.cause ?? err
    const code = (reason as { code?: string })?.code ?? ''
    const message = controller.signal.aborted ? 'timeout' : code || (reason as Error)?.message || 'network error'
    throw new FetchError('network', message)
  } finally {
    clearTimeout(timer)
    if (dispatcher) void dispatcher.close().catch(() => {})
  }
}

function parseDate(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  // "2026-12-23 11:26:15 +0800" 这类写法换成 ISO 形式再解析
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value) ? value.replace(' ', 'T') : value
  const date = new Date(normalized)
  const time = date.getTime()
  if (!Number.isFinite(time) || time > Date.now() + 24 * 3600 * 1000 || time < Date.UTC(2005, 0, 1)) return null
  return date.toISOString()
}

function pickSummary(entry: Json, source: SourceConfig): string {
  const candidates = [
    entry.description,
    entry.summary,
    entry['content:encoded'],
    entry.content,
    entry['dc:description'],
  ]
  let best = ''
  for (const candidate of candidates) {
    const text = toText(textOf(candidate))
    if (text.length > best.length) best = text
    // 优先用 description：够长就不再看正文
    if (candidate === entry.description && text.length >= 40) {
      best = text
      break
    }
  }
  if (source.summaryStrip) best = best.replace(new RegExp(source.summaryStrip), '')
  best = collapse(best)
  const title = collapse(textOf(entry.title)).toLowerCase()
  if (title.length >= 8 && best.toLowerCase().startsWith(title)) best = collapse(best.slice(title.length).replace(/^[\s|｜:：-]+/, ''))
  if (best.length < 12) return ''
  return truncate(best, 150)
}

function buildItem(source: SourceConfig, raw: { title: string; url: string; date: string | null; summary: string }, now: string, previous: Map<string, Item>): Item | null {
  const title = collapse(decodeEntities(raw.title))
  const url = cleanUrl(raw.url)
  if (title.length < 4 || !/^https?:\/\//i.test(url)) return null
  const id = `${source.id}:${url}`
  // 没有日期的条目：沿用上次的时间，避免每次刷新都冒到最前面
  let publishedAt = raw.date ?? previous.get(id)?.publishedAt ?? now
  if (raw.date && source.timeShiftHours) {
    const shifted = new Date(new Date(raw.date).getTime() - source.timeShiftHours * 3600 * 1000)
    publishedAt = shifted.toISOString()
  }
  return {
    id,
    sourceId: source.id,
    title: truncate(title, 200),
    url,
    publishedAt,
    summary: raw.summary,
    topic: classifyTopic(title, raw.summary, source.topic),
  }
}

function parseRss(source: SourceConfig, xml: string, now: string, previous: Map<string, Item>, feeds: Map<string, string>): Item[] {
  let doc: Json
  try {
    doc = xmlParser.parse(sanitizeXml(xml)) as Json
  } catch (err) {
    throw new FetchError('parse', `XML 解析失败：${(err as Error).message}`)
  }
  const root = (doc.rss ?? doc.feed ?? doc['rdf:RDF'] ?? doc) as Json
  const channel = (root.channel ?? root) as Json
  const entries = [...(((channel.item ?? root.item) as Json[] | undefined) ?? []), ...((root.entry as Json[] | undefined) ?? [])]

  const items: Item[] = []
  for (const entry of entries) {
    const links = Array.isArray(entry.link) ? (entry.link as Json[]) : entry.link ? [entry.link as Json] : null
    // RSS 使用文本链接，Atom 使用属性。混合订阅优先采用原文链接，再回退到网址形式的标识。
    const linkRaw = links?.map((link) => textOf(link).trim()).find((url) => /^https?:\/\//i.test(url))
    const atomLink =
      links
        ?.map((link) => ({ href: textOf(link?.['@href']), rel: textOf(link?.['@rel']) }))
        .find((link) => link.href && (link.rel === 'alternate' || !link.rel))?.href ?? ''
    const guid = textOf(entry.id ?? entry.guid).trim()
    const url = atomLink || linkRaw || (/^https?:\/\//i.test(guid) ? guid : '')
    if (!url) continue
    const date = parseDate(textOf(entry.pubDate ?? entry.published ?? entry.updated ?? entry['dc:date']))
    let summary = source.hackerNews ? '' : pickSummary(entry as Json, source)
    if (source.hackerNews) {
      const description = textOf(entry.description)
      const points = /Points:\s*(\d+)/i.exec(description)?.[1]
      const comments = /# Comments:\s*(\d+)/i.exec(description)?.[1]
      if (points) summary = `Hacker News 热度 ${points} 分${comments ? ` · ${comments} 条评论` : ''}`
    }
    const item = buildItem(source, { title: textOf(entry.title), url, date, summary }, now, previous)
    if (item) {
      items.push(item)
      // 部分来源把整篇图文放在描述中。只采纳长篇多段正文及已知的快讯格式。
      const description = textOf(entry.description)
      const complete = (description.match(/<p\b/gi)?.length ?? 0) >= 3 && toText(description).length >= 500
      const flash = source.id === '36kr' && item.url.includes('/newsflashes/')
      const full = textOf(entry['content:encoded']) || textOf(entry.content) || (complete || flash ? description : '')
      if (full && full.length <= 1000000) feeds.set(item.id, full)
      else feeds.delete(item.id)
    }
  }
  return items
}

/** 没有 RSS 的站点：直接从列表页里找文章链接 */
function parseHtmlListing(source: SourceConfig, html: string, now: string, previous: Map<string, Item>): Item[] {
  const base = new URL(source.url)
  const prefix = source.linkPrefix ?? '/'
  const times: { index: number; date: string }[] = []
  for (const match of html.matchAll(/<time\b[^>]*>([^<]+)<\/time>/gi)) {
    const date = parseDate(match[1])
    if (date) times.push({ index: match.index ?? 0, date })
  }

  const linkRe = /<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
  const links: { index: number; href: string; inner: string }[] = []
  for (const match of html.matchAll(linkRe)) {
    let url: URL
    try {
      url = new URL(decodeEntities(match[1]), base)
    } catch {
      continue
    }
    if (url.origin !== base.origin || !url.pathname.startsWith(prefix) || url.pathname === prefix) continue
    const href = cleanUrl(url.toString())
    links.push({ index: match.index ?? 0, href, inner: match[2] })
  }

  const items: Item[] = []
  const seen = new Set<string>()
  for (const link of links) {
    // 栏目链接（如 "Policy"）只是普通文字，文章标题链接里带标题标签
    const heading = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(link.inner)?.[1]
    if (seen.has(link.href) || !heading) continue
    const title = toText(heading)
    if (title.length < 10) continue
    const before = [...times].reverse().find((t) => t.index < link.index && link.index - t.index < 2500)
    const after = times.find((t) => t.index > link.index && t.index - link.index < 2500)
    if (!before && !after) continue
    seen.add(link.href)
    // 标题链接内部或紧随其后的段落当作摘要
    const own = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(link.inner)?.[1]
    const tail = html.slice(link.index, link.index + link.inner.length + 600)
    const next = /<\/a>\s*<p\b[^>]*>([\s\S]*?)<\/p>/.exec(tail)?.[1]
    const summary = toText(own ?? next ?? '')
    const item = buildItem(
      source,
      { title, url: link.href, date: before?.date ?? after?.date ?? null, summary: summary.length >= 12 ? truncate(summary, 150) : '' },
      now,
      previous,
    )
    if (item) items.push(item)
  }
  return items
}

/** 掘金官方分类编号，覆盖 AI 编程、前后端、移动端、人工智能与开发工具。 */
const technicalCategories = new Set([
  '7717586684593831946', '6809637769959178254', '6809637767543259144',
  '6809635626879549454', '7717904997152718898', '6809635626661445640',
  '6809637773935378440', '6809637771511070734',
])

/** 解析两个平台的公开热榜。先按榜单顺序去重、限额，再交给时间线统一排序。 */
function parseRanking(source: SourceConfig, body: string, now: string, previous: Map<string, Item>): Item[] {
  let payload: Json
  try {
    payload = JSON.parse(body)
  } catch {
    throw new FetchError('parse', '榜单未返回有效 JSON')
  }
  if (!Array.isArray(payload?.data) || (payload.err_no != null && payload.err_no !== 0)) {
    throw new FetchError('parse', '榜单数据不可用')
  }

  // 数据结构正常但全被过滤时返回空列表，仅在没有有效榜单记录时回退缓存。
  let validRanking = false
  const items = new Map<string, Item>()
  for (const row of payload.data) {
    const zhihu = source.type === 'zhihu'
    const entry = zhihu ? row?.target : row?.content
    if (typeof entry?.title !== 'string' || !entry.title.trim()) continue
    let url: string
    let summary: string
    if (zhihu) {
      // 数字型问题编号可能超过 JS 安全整数，优先从网址或卡片标识提取原始数字串。
      const id = /\/questions?\/(\d+)(?:[/?#]|$)/.exec(entry.url)?.[1] ?? /^Q_(\d+)$/.exec(row.card_id)?.[1]
      if (entry.type !== 'question' || !id) continue
      validRanking = true
      url = 'https://www.zhihu.com/question/' + id
      summary = [textOf(row.detail_text), toText(textOf(entry.excerpt))].filter(Boolean).join(' · ')
    } else {
      if (typeof entry.content_id !== 'string' || !/^\d+$/.test(entry.content_id)) continue
      if (typeof entry.category_id !== 'string') continue
      validRanking = true
      if (!technicalCategories.has(entry.category_id)) continue
      url = 'https://juejin.cn/post/' + entry.content_id
      const stats = row.content_counter
      summary = toText(textOf(entry.brief)) || [
        Number.isFinite(stats?.view) && stats.view + ' 阅读',
        Number.isFinite(stats?.like) && stats.like + ' 赞',
        Number.isFinite(stats?.comment_count) && stats.comment_count + ' 评论',
      ].filter(Boolean).join(' · ')
    }
    if (!isRelevant(source.type, entry.title)) continue
    const seconds = Number(zhihu ? entry.created : entry.ctime)
    const date = seconds > 0 && seconds < 1e10 ? parseDate(new Date(seconds * 1000).toISOString()) : null
    const item = buildItem(source, { title: entry.title, url, date, summary: truncate(summary, 150) }, now, previous)
    if (item && !items.has(item.id)) items.set(item.id, item)
    if (items.size >= (source.maxItems ?? 30)) break
  }
  if (!validRanking) throw new FetchError('empty', '榜单没有有效记录')
  return [...items.values()]
}

/** 抓取并解析一个来源；失败时抛出 FetchError */
export async function fetchSource(source: SourceConfig, options: FetchOptions): Promise<Item[]> {
  const body = await download(source.url, source.id, options)
  const now = new Date().toISOString()
  if (source.type === 'rss' && !/<(rss|feed|rdf:RDF)\b/i.test(body)) {
    throw new FetchError('parse', '站点返回的不是订阅源（可能被反爬拦截）')
  }
  let items: Item[]
  if (source.type === 'html') items = parseHtmlListing(source, body, now, options.previous)
  else if (source.type === 'zhihu' || source.type === 'juejin') items = parseRanking(source, body, now, options.previous)
  else items = parseRss(source, body, now, options.previous, options.feeds)
  if (!items.length && source.type !== 'zhihu' && source.type !== 'juejin') {
    throw new FetchError('empty', '没有解析到任何条目')
  }
  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  return items.slice(0, source.maxItems ?? 30)
}
