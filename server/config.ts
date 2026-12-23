import fs from 'node:fs'
import path from 'node:path'
import type { SourceConfig } from '../shared/types.js'

export interface Settings {
  port: number
  /** 代理地址，留空表示不使用代理 */
  proxyUrl: string
  /** 自动刷新间隔（分钟） */
  refreshMinutes: number
  /** 单个来源的抓取超时 */
  timeoutMs: number
  root: string
  dataDir: string
  distDir: string
  sourcesPath: string
}

export function loadSettings(root: string): Settings {
  const env = process.env
  const num = (value: string | undefined, fallback: number) => {
    const n = Number(value)
    return value && Number.isFinite(n) && n > 0 ? n : fallback
  }
  return {
    port: num(env.PORT, 4173),
    proxyUrl: env.PROXY_URL || env.HTTPS_PROXY || env.https_proxy || '',
    refreshMinutes: num(env.REFRESH_MINUTES, 10),
    timeoutMs: num(env.FETCH_TIMEOUT_SECONDS, 20) * 1000,
    root,
    dataDir: env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(root, 'data'),
    distDir: path.join(root, 'dist'),
    sourcesPath: path.join(root, 'config', 'sources.json'),
  }
}

export function loadSources(settings: Settings): SourceConfig[] {
  const raw = JSON.parse(fs.readFileSync(settings.sourcesPath, 'utf8'))
  const list: unknown = raw.sources
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`config/sources.json 里没有配置任何来源`)
  }
  const ids = new Set<string>()
  return list.map((entry, index) => {
    const s = entry as Partial<SourceConfig>
    for (const key of ['id', 'name', 'url', 'home'] as const) {
      if (!s[key]) throw new Error(`config/sources.json 第 ${index + 1} 个来源缺少字段 ${key}`)
    }
    if (ids.has(s.id as string)) throw new Error(`config/sources.json 里 id 重复：${s.id}`)
    ids.add(s.id as string)
    return {
      maxItems: 30,
      weight: 1,
      lang: 'zh',
      type: 'rss',
      ...s,
    } as SourceConfig
  })
}
