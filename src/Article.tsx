import { articleData } from './lib/site'
import { useEffect, useState } from 'react'
import type { Item } from '../shared/types'
import { usePrefs } from './lib/storage'

/** 详情接口先返回标题和来源，正文为空字符串时只展示摘要。 */
interface Detail {
  /** 当前文章的列表信息。 */
  item: Item
  /** 原始发布站点。 */
  source: string
  /** 仅使用服务端经过白名单清洗的排版内容。 */
  html?: string
}

/** 独立阅读页，支持直接访问和刷新，退出时终止轮询。 */
export default function Article({ id }: { id: string }) {
  usePrefs()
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
    void load()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [id])

  return (
    <main className="reader">
      <a className="reader-home" href={import.meta.env.BASE_URL}>← AI 科技日报</a>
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
