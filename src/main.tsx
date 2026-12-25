import { initStorage } from './lib/storage'
import Article from './Article'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// 详情页直接读取单篇正文，避免挂载首页的定时刷新。
const articleId = (import.meta.env.MODE === 'pages' || location.pathname === '/article') ? new URLSearchParams(location.search).get('id') : null

// 等待迁移结束，防止首页用默认值覆盖旧记录。
void initStorage().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {articleId ? <Article id={articleId} /> : <App />}
    </StrictMode>,
  )
})
