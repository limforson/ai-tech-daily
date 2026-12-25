import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import compression from 'compression'
import express from 'express'
import { loadSettings, loadSources } from './config.js'
import { Store } from './store.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const settings = loadSettings(root)
const sources = loadSources(settings)
const store = new Store(settings, sources)

if (settings.proxyUrl) console.log(`[server] 代理：${maskUrl(settings.proxyUrl)}（仅直连失败时使用）`)
else console.log('[server] 未配置代理（PROXY_URL），全部直连')

const app = express()
app.disable('x-powered-by')
app.use(compression())

// 只允许查询当前列表中的文章，客户端无法指定任意抓取地址。
app.get('/api/article', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const item = store.getState().items.find(entry => entry.id === req.query.id)
  if (!item) return res.status(404).json({ error: '文章已不在当前列表中' })
  const html = store.articles.open(item)
  const source = sources.find(entry => entry.id === item.sourceId)?.name
  return res.status(html === undefined ? 202 : 200).json({ item, source, html })
})

app.get('/api/state', (req, res) => {
  const state = store.getState()
  const etag = typeof req.query.etag === 'string' ? req.query.etag : ''
  res.setHeader('Cache-Control', 'no-store')
  if (etag && etag === state.updatedAt) {
    res.json({ changed: false, refreshing: state.refreshing, serverTime: new Date().toISOString() })
    return
  }
  res.json({ changed: true, state, serverTime: new Date().toISOString() })
})

app.post('/api/refresh', (_req, res) => {
  void store.refreshAll(true)
  res.status(202).json({ accepted: true })
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }))

app.use(
  express.static(settings.distDir, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store')
      else res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    },
  }),
)

// 首屏数据直接内联进 HTML，打开页面不需要再发一次请求
app.get('*', (_req, res) => {
  const indexPath = path.join(settings.distDir, 'index.html')
  let html: string
  try {
    html = fs.readFileSync(indexPath, 'utf8')
  } catch {
    res.status(503).type('text/plain').send('还没有构建前端：请先执行 npm run build')
    return
  }
  // 详情页只请求当前文章，无需内联整份资讯列表。
  if (_req.path === '/article') {
    res.setHeader('Cache-Control', 'no-store')
    return res.type('html').send(html)
  }
  const boot = JSON.stringify({ state: store.getState(), serverTime: new Date().toISOString() }).replace(/</g, '\\u003c')
  res.setHeader('Cache-Control', 'no-store')
  res.type('html').send(html.replace('<!--BOOT-->', () => `window.__BOOT__=${boot};`))
})

const server = app.listen(settings.port, () => {
  console.log(`[server] AI 科技日报已启动：http://localhost:${settings.port}`)
})
store.start()

function shutdown() {
  store.stop()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 1500).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

function maskUrl(value: string): string {
  try {
    const u = new URL(value)
    if (u.password) u.password = '***'
    return u.toString()
  } catch {
    return '(已配置)'
  }
}
