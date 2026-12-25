import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { loadSettings, loadSources } from '../dist-server/server/config.js'
import { Store } from '../dist-server/server/store.js'
import { extract, readPage } from '../dist-server/server/reader.js'

/** 执行 npm run build:pages 时单次聚合，构建期间不启动常驻队列。 */
const settings = loadSettings(process.cwd())
const store = new Store(settings, loadSources(settings))
await store.refreshAll(true, false)
store.stop()
const state = store.getState()
if (!state.items.length) throw new Error('没有可用资讯，保留上次发布版本')
const serverTime = new Date().toISOString()
mkdirSync('dist/articles', { recursive: true })
writeFileSync('dist/state.json', JSON.stringify({ changed: true, state, serverTime }))

/** 每个来源逐篇处理，限制同时工作的来源数量。 */
const sources = [...state.sources]
let total = 0
async function publishSource() {
  while (sources.length) {
    const source = sources.shift()
    let count = 0
    for (const item of state.items.filter(entry => entry.sourceId === source.id)) {
      let html = ''
      try {
        const feed = store.articles.feeds.get(item.id) || ''
        if (!/禁止转载|不得转载|付费阅读|登录后阅读/.test(feed + item.summary)) {
          html = extract(feed, item.url, true)
          if (!html) {
            await delay(2000)
            html = await readPage(item.url)
          }
        }
      } catch { /* 单篇不可用时保留摘要与原文链接 */ }
      const key = createHash('sha256').update(item.id).digest('hex')
      writeFileSync('dist/articles/' + key + '.json', JSON.stringify({ item, source: source.name, html }))
      if (html) count++
    }
    total += count
    console.log(source.name, count, '/', source.itemCount)
  }
}
await Promise.all(Array.from({ length: 5 }, publishSource))
console.log('全文数量', total, '资讯总数', state.items.length)
