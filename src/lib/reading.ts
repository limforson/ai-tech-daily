import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'

/** 仅拦截站内文章的普通点击，保留复制地址、在新标签页打开等浏览器操作。 */
export function useReading(onRead: (id: string) => void) {
  // 保留列表 DOM 和滚动容器，详情使用独立滚动区域。
  const [articleId, setArticleId] = useState<string | null>(null)
  // 返回时将键盘焦点交还原链接，不让浏览器自动滚动。
  const origin = useRef<HTMLAnchorElement | null>(null)
  const reader = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    /** 后退和前进只切换阅读视图，不重新初始化列表。 */
    const navigate = () => setArticleId(history.state?.dailyArticle ?? null)
    window.addEventListener('popstate', navigate)
    return () => {
      window.removeEventListener('popstate', navigate)
      history.scrollRestoration = previous
    }
  }, [])

  useLayoutEffect(() => {
    if (articleId) {
      const title = document.title
      document.body.classList.add('reading')
      reader.current?.focus({ preventScroll: true })
      return () => {
        document.body.classList.remove('reading')
        document.title = title
      }
    }
    origin.current?.focus({ preventScroll: true })
  }, [articleId])

  /** 首页统一处理头条、时间线和稍后读链接，地址仍可直接分享。 */
  function openArticle(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-article]')
    const id = link?.dataset.article
    if (!link || !id) return
    event.preventDefault()
    origin.current = link
    history.pushState({ dailyArticle: id }, '', link.href)
    setArticleId(id)
    onRead(id)
  }

  return { articleId, reader, openArticle }
}
