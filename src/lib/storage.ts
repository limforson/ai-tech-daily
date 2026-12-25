import { useCallback, useState } from 'react'
import type { Prefs } from './types'
import type { Item } from '../../shared/types'

/** 旧版偏好与主题键，仅在迁移时读取。 */
const KEY = 'aitd:prefs:v1'
const THEME = 'aitd:theme'
/** 数据库不可用时继续在内存中阅读。 */
let db: IDBDatabase | undefined
/** 当前页面的偏好快照，写入前同步更新，避免同页跳转丢失已读标记。 */
let current: Prefs = {
  theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  readIds: [], savedIds: [], seenIds: [], visited: false, lastVisitAt: null,
}

/** 详情页与缓存共用的数据结构。 */
export interface Detail {
  /** 列表文章。 */
  item: Item
  /** 原始来源名称。 */
  source: string
  /** 服务端清洗后的正文，排队时尚未返回。 */
  html?: string
}

/** 调用 openDatabase() 初始化偏好和正文两个独立存储区。 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ai-tech-daily', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('prefs')
      request.result.createObjectStore('articles').createIndex('expires', 'expires')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('数据库升级被阻塞'))
  })
}

/** 调用 committed(tx) 等待整个事务提交，单个请求成功不能保证数据已落盘。 */
function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}

/** 首次启动读取旧偏好；无法访问或解析时保留原记录。 */
function legacyPrefs() {
  try {
    const raw = localStorage.getItem(KEY)
    const theme = localStorage.getItem(THEME)
    if (!raw && !theme) return
    const parsed: Partial<Prefs> = JSON.parse(raw || '{}')
    const selected = parsed.theme ?? theme
    return { ...current, ...parsed, theme: selected === 'dark' || selected === 'light' ? selected : current.theme }
  } catch { return undefined }
}

/** 挂载前调用一次 initStorage()。在同一事务内检查和迁移，防止多个标签页覆盖新数据。 */
export async function initStorage() {
  const legacy = legacyPrefs()
  if (legacy) current = legacy
  try {
    const connection = await openDatabase()
    connection.onversionchange = () => connection.close()
    const tx = connection.transaction('prefs', 'readwrite')
    const store = tx.objectStore('prefs')
    const request = store.get(KEY)
    request.onsuccess = () => {
      if (request.result) current = request.result
      else if (legacy) store.put(legacy, KEY)
    }
    await committed(tx)
    db = connection
    if (legacy && !request.result) {
      localStorage.removeItem(KEY)
      localStorage.removeItem(THEME)
    }
  } catch (error) {
    console.warn('浏览器存储暂不可用，保留原有记录', error)
  }
  document.documentElement.dataset.theme = current.theme
}

/** 首页调用 usePrefs()，仅在偏好实际变更时提交，详情页无需重复写入。 */
export function usePrefs(): [Prefs, (update: (prev: Prefs) => Prefs) => void] {
  const [prefs, setPrefs] = useState(current)
  const update = useCallback((fn: (prev: Prefs) => Prefs) => {
    current = fn(current)
    setPrefs(current)
    document.documentElement.dataset.theme = current.theme
    if (!db) return
    try {
      const tx = db.transaction('prefs', 'readwrite')
      tx.objectStore('prefs').put(current, KEY)
      void committed(tx).catch(error => console.warn('保存阅读记录失败', error))
    } catch (error) { console.warn('保存阅读记录失败', error) }
  }, [])
  return [prefs, update]
}

/** 调用 readArticle(id) 读取一天内缓存的完整正文，未命中时仍使用原详情接口。 */
export async function readArticle(id: string): Promise<Detail | undefined> {
  if (!db) return
  try {
    const tx = db.transaction('articles')
    const request = tx.objectStore('articles').get(id)
    await committed(tx)
    const record = request.result
    if (record?.expires > Date.now() && record.detail?.item?.id === id && record.detail.html) return record.detail
  } catch { /* 读取失败不影响在线阅读 */ }
}

/** 调用 cacheArticle(detail) 缓存已打开的全文，按过期时间淘汰，最多保留 100 篇。 */
export async function cacheArticle(detail: Detail) {
  if (!db || !detail.html) return
  try {
    const tx = db.transaction('articles', 'readwrite')
    const store = tx.objectStore('articles')
    const now = Date.now()
    store.put({ detail, expires: now + 86400000 }, detail.item.id)
    const index = store.index('expires')
    const count = store.count()
    const cursor = index.openKeyCursor()
    let removed = 0
    cursor.onsuccess = () => {
      const entry = cursor.result
      if (!entry || (Number(entry.key) > now && count.result - removed <= 100)) return
      store.delete(entry.primaryKey)
      removed++
      entry.continue()
    }
    await committed(tx)
  } catch { /* 配额不足时仍可阅读当前正文 */ }
}
