import { articleData } from './lib/site'
import { useEffect, useState } from 'react'
import { cacheArticle, readArticle, type Detail } from './lib/storage'

/** 独立阅读页，支持直接访问和刷新，退出时终止轮询。 */
export default function Article({ id }: { id: string }) {
  const [detail, setDetail] = useState<Detail>()
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let timer: number
    const deadline = Date.now() + 45000
    /** 仅在服务端仍在排队时继续查询，超时保留摘要。 */
    async function load() {
      try {
        const response = await fetch(await articleData(id), {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        })
        if (response.status === 404) return setError('这篇文章已不在当前资讯列表中。')
        if (!response.ok) throw new Error()
        const data: Detail = await response.json()
        if (controller.signal.aborted) return
        if (data.item.id !== id) throw new Error()
        if (response.status === 200 && data.html) void cacheArticle(data)
        setDetail(data)
        document.title = data.item.title + ' · AI 科技日报'
        if (response.status === 202) {
          if (Date.now() >= deadline) return setError('正文仍在处理中，请稍后刷新。')
          timer = window.setTimeout(load, 1200)
        }
      } catch {
        if (!controller.signal.aborted) setError('暂时无法加载文章，请稍后刷新。')
      }
    }
    // 先查本机正文，未命中时才发起网络请求，回退摘要不占用正文缓存。
    void readArticle(id).then(cached => {
      if (controller.signal.aborted) return
      if (!cached) return load()
      setDetail(cached)
      document.title = cached.item.title + ' · AI 科技日报'
    })
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [id])

  /** 列表打开的文章后退到原历史记录，外部直达保留首页链接。 */
  function returnHome(event: React.MouseEvent<HTMLAnchorElement>) {
    if (history.state?.dailyArticle !== id || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    history.back()
  }

  return (
    <main className="reader">
      <a className="reader-home" onClick={returnHome} href={import.meta.env.BASE_URL}>← AI 科技日报</a>
      {detail && (
        <article>
          <h1>{detail.item.title}</h1>
          <p className="reader-source">
            来源：<a href={detail.item.url} target="_blank" rel="noopener noreferrer">{detail.source}</a>
          </p>
          {detail.html ? (
            <div className="reader-body" dangerouslySetInnerHTML={{ __html: detail.html }} />
          ) : (
            <>
              {detail.item.summary && <p className="reader-summary">摘要 · {detail.item.summary}</p>}
              {!error && <p role="status">{detail.html === undefined ? '正在加载正文…' : '暂时无法提供全文，可点击上方来源阅读原文。'}</p>}
            </>
          )}
        </article>
      )}
      {!detail && !error && <p role="status">正在打开文章…</p>}
      {error && <p role="alert">{error}</p>}
    </main>
  )
}
