import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Item, Topic } from '../shared/types'
import Article from './Article'
import { useReading } from './lib/reading'
import { Lead } from './components/Lead'
import { ArrowUpIcon } from './components/Icons'
import { Masthead } from './components/Masthead'
import { Rail, Sheet } from './components/Rail'
import { FilterBar, Timeline, type RowHandlers } from './components/Timeline'
import { useFeed, useTicker } from './lib/hooks'
import { pickLead } from './lib/select'
import { usePrefs } from './lib/storage'
import { TOPIC_LABELS } from './lib/types'

const EMPTY: Item[] = []
const KEEP_IDS = 3000

export default function App() {
  const [prefs, updatePrefs] = usePrefs()
  // 只看新期间保留已打开的文章位置，退出该筛选后恢复正常的新增判断。
  const [retained, setRetained] = useState<ReadonlySet<string>>(() => new Set())

  const [topic, setTopic] = useState<Topic | 'all'>('all')
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [onlyNew, setOnlyNew] = useState(false)
  const [savedOnly, setSavedOnly] = useState(false)
  const [sheet, setSheet] = useState<'sources' | 'saved' | null>(null)
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(() => new Set())
  const [lastVisitAt, setLastVisitAt] = useState<string | null>(null)
  const [pendingNew, setPendingNew] = useState(0)

  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const initialised = useRef(false)

  const { articleId, reader, openArticle } = useReading((id) => {
    if (onlyNew && newIds.has(id)) setRetained(prev => new Set([...prev, id]))
    markRead(id, true)
  })
  const { data, offline, refresh } = useFeed(!!articleId)
  const now = useTicker(30000, !!articleId)

  useEffect(() => {
    if (!onlyNew && retained.size) setRetained(new Set())
  }, [onlyNew, retained])

  const state = data?.state ?? null
  const items = state?.items ?? EMPTY
  const sourcesById = useMemo(() => new Map(state?.sources.map((source) => [source.id, source]) ?? []), [state?.sources])

  // "新"的判断：不在上次打开时的 seenIds 里，就是上次打开之后新出现的
  useEffect(() => {
    if (!state || state.items.length === 0) return
    const current = prefsRef.current
    const seen = new Set(current.seenIds)
    const fresh = state.items.filter((item) => !seen.has(item.id))
    const first = !initialised.current
    initialised.current = true
    if (first) {
      setLastVisitAt(current.visited ? current.lastVisitAt : null)
      if (current.visited && fresh.length) setNewIds(new Set(fresh.map((item) => item.id)))
    } else if (fresh.length) {
      setNewIds((prev) => new Set([...prev, ...fresh.map((item) => item.id)]))
      if (window.scrollY > 400) setPendingNew((count) => count + fresh.length)
    }
    updatePrefs((prev) => ({
      ...prev,
      visited: true,
      lastVisitAt: new Date().toISOString(),
      seenIds: [...fresh.map((item) => item.id), ...prev.seenIds].slice(0, KEEP_IDS),
    }))
  }, [state, updatePrefs])

  // 按 / 聚焦搜索
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (history.state?.dailyArticle || event.key !== '/' || event.metaKey || event.ctrlKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      event.preventDefault()
      document.querySelector<HTMLInputElement>('.search input')?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    document.body.classList.toggle('sheet-open', sheet !== null)
    return () => document.body.classList.remove('sheet-open')
  }, [sheet])

  const readSet = useMemo(() => new Set(prefs.readIds), [prefs.readIds])
  const savedSet = useMemo(() => new Set(prefs.savedIds), [prefs.savedIds])

  const markRead = useCallback((id: string, read: boolean) => {
    updatePrefs((prev) => {
      if (read) return { ...prev, readIds: [id, ...prev.readIds.filter((x) => x !== id)].slice(0, KEEP_IDS) }
      return { ...prev, readIds: prev.readIds.filter((x) => x !== id) }
    })
    if (read) setNewIds((prev) => {
      if (!prev.has(id)) return prev
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }, [updatePrefs])

  const pickSource = useCallback((id: string | null) => {
    setSourceId((prev) => (prev === id ? null : id))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  /** 右侧选择来源时只重置分类，取消来源和点击时间线来源时保留当前分类。 */
  const pickRailSource = (id: string | null) => {
    if (id !== null) setTopic('all')
    pickSource(id)
  }

  const handlers: RowHandlers = useMemo(
    () => ({
      isNew: (id) => newIds.has(id),
      isRead: (id) => readSet.has(id),
      isSaved: (id) => savedSet.has(id),
      onToggleRead: (id) => markRead(id, !readSet.has(id)),
      onToggleSaved: (id) =>
        updatePrefs((prev) => ({
          ...prev,
          savedIds: prev.savedIds.includes(id) ? prev.savedIds.filter((x) => x !== id) : [id, ...prev.savedIds],
        })),
      onPickSource: (id) => pickSource(id),
    }),
    [newIds, readSet, savedSet, markRead, updatePrefs, pickSource],
  )

  const terms = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query])
  const matchesQuery = useCallback(
    (item: Item) => {
      if (terms.length === 0) return true
      const haystack = `${item.title} ${item.summary} ${sourcesById.get(item.sourceId)?.name ?? ''} ${TOPIC_LABELS[item.topic]}`.toLowerCase()
      return terms.every((term) => haystack.includes(term))
    },
    [terms, sourcesById],
  )

  // 分类计数与列表共用搜索、来源、新增和稍后读条件，切换分类时保留其余条件。
  const candidates = useMemo(
    () => items.filter((item) =>
      (!sourceId || item.sourceId === sourceId) &&
      (!onlyNew || newIds.has(item.id) || retained.has(item.id)) &&
      (!savedOnly || savedSet.has(item.id)) &&
      matchesQuery(item),
    ),
    [items, sourceId, onlyNew, savedOnly, newIds, retained, savedSet, matchesQuery],
  )
  const filtered = useMemo(
    () => topic === 'all' ? candidates : candidates.filter((item) => item.topic === topic),
    [candidates, topic],
  )

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: 0 }
    for (const item of candidates) {
      result.all++
      result[item.topic] = (result[item.topic] ?? 0) + 1
    }
    return result
  }, [candidates])

  const filtersActive = topic !== 'all' || !!sourceId || terms.length > 0 || onlyNew || savedOnly
  const newInView = filtersActive ? filtered.filter((item) => newIds.has(item.id)).length : newIds.size
  const savedItems = useMemo(() => items.filter((item) => savedSet.has(item.id)), [items, savedSet])

  const { lead, rest } = useMemo(
    () => (filtersActive ? { lead: null, rest: [] } : pickLead(items, new Map(state?.sources.map((source) => [source.id, source.weight]) ?? []), now.getTime())),
    [filtersActive, items, state?.sources, now],
  )
  const featuredIds = useMemo(() => new Set([lead?.id, ...rest.map((item) => item.id)].filter(Boolean) as string[]), [lead, rest])
  const timelineItems = useMemo(() => (lead ? filtered.filter((item) => !featuredIds.has(item.id)) : filtered), [filtered, lead, featuredIds])

  // 仅主动切换分类时定位，来源变化、列表刷新和详情返回都不触发。
  const listRef = useRef<HTMLElement>(null)
  const pendingTopicScroll = useRef(false)

  /** 分类更新后按实际筛选栏高度对齐第一篇文章，兼容移动端换行和空结果。 */
  useLayoutEffect(() => {
    if (!pendingTopicScroll.current) return
    pendingTopicScroll.current = false
    const bar = listRef.current?.querySelector('.filterbar')
    const first = listRef.current?.querySelector('.row, .empty')
    if (!bar || !first) return
    const top = window.scrollY + first.getBoundingClientRect().top - bar.getBoundingClientRect().height
    window.scrollTo({ top, behavior: 'instant' })
  }, [topic])

  /** 切换分类时保留搜索、来源和阅读状态筛选。 */
  const switchTopic = (next: Topic | 'all') => {
    if (topic === next) return
    pendingTopicScroll.current = true
    setTopic(next)
  }

  const markAllRead = () => {
    updatePrefs((prev) => ({ ...prev, readIds: [...items.map((item) => item.id), ...prev.readIds].slice(0, KEEP_IDS) }))
    setRetained(new Set())
    setNewIds(new Set())
  }
  const clearFilters = () => {
    setTopic('all')
    setSourceId(null)
    setQuery('')
    setOnlyNew(false)
    setSavedOnly(false)
  }
  const backToTop = () => {
    setPendingNew(0)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // 服务端完成抓取后仍为空时，提供明确的失败提示和重试入口。
  const exhausted = !!state && !state.refreshing && !items.length
  const booting = !state || state.items.length === 0

  const list = (
    <div className="page" inert={!!articleId} onClick={openArticle}>
      <Masthead
        now={now}
        updatedAt={state?.updatedAt ?? null}
        refreshing={state?.refreshing ?? false}
        offline={offline}
        total={items.length}
        newCount={newInView}
        savedCount={savedItems.length}
        lastVisitAt={lastVisitAt}
        sources={state?.sources ?? []}
        query={query}
        onQuery={setQuery}
        onRefresh={() => void refresh()}
        theme={prefs.theme}
        onToggleTheme={() => updatePrefs((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))}
        onOpenPanel={setSheet}
      />

      {booting ? (
        <section className="boot" aria-live="polite">
          <h2 className="boot-title">{offline ? '暂时无法连接服务器' : exhausted ? '暂时没有可用资讯' : state ? '正在排版今天的资讯…' : '正在连接服务器…'}</h2>
          <p className="boot-note">
            {offline ? '请检查网络和服务状态，页面会自动重连。' : exhausted ? '请检查下方来源状态或稍后重试。' : '正在从各个来源抓取内容，已有资讯会陆续显示。'}
            {(offline || exhausted) && <button className="link-btn" onClick={() => void refresh()}>立即重试</button>}
          </p>
          {state && state.sources.length > 0 && (
            <ul className="boot-sources">
              {state.sources.map((source) => (
                <li key={source.id} className={`boot-source${source.state === 'ok' ? ' is-ok' : ''}`}>
                  <span className={`dot dot-${source.state}`} />
                  {source.name}
                  <span className="boot-count">{source.state === 'ok' ? `${source.itemCount} 条` : source.state === 'failed' ? '失败' : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          {lead && (
            <Lead
              lead={lead}
              rest={rest}
              sources={sourcesById}
              now={now}
              isNew={handlers.isNew}
            />
          )}

          <div className="layout">
            <main className="main" ref={listRef}>
              <FilterBar
                topic={topic}
                onTopic={switchTopic}
                counts={counts}
                onlyNew={onlyNew}
                onOnlyNew={setOnlyNew}
                newCount={newInView}
                savedOnly={savedOnly}
                onSavedOnly={setSavedOnly}
                savedCount={savedItems.length}
                onMarkAllRead={markAllRead}
                resultCount={filtered.length}
                filtered={filtersActive}
                query={query}
                onClearFilters={clearFilters}
              />
              {timelineItems.length === 0 ? lead ? null : (
                <p className="empty">
                  {savedOnly ? '这个列表还是空的。' : '没有符合条件的资讯。'}
                  <button className="link-btn" onClick={clearFilters}>
                    清除筛选
                  </button>
                </p>
              ) : (
                <Timeline items={timelineItems} sources={sourcesById} now={now} {...handlers} />
              )}
            </main>
            <Rail
              sources={state?.sources ?? []}
              refreshing={state?.refreshing ?? false}
              refreshMinutes={state?.refreshMinutes ?? 10}
              activeSource={sourceId}
              onPickSource={pickRailSource}
              saved={savedItems}
              sourcesById={sourcesById}
              onUnsave={handlers.onToggleSaved}
            />
          </div>
        </>
      )}

      <footer className="foot">
        <p>资讯来自各来源公开的 RSS / Atom 订阅、热门榜单及新闻页面，点标题在站内阅读，点击文章来源可查看原文，版权归原作者所有。阅读进度、稍后读都只保存在这台设备的浏览器里。</p>
        <p className="foot-sources">
          {(state?.sources ?? []).map((source) => (
            <a key={source.id} href={source.home} target="_blank" rel="noopener noreferrer">
              {source.name}
            </a>
          ))}
        </p>
      </footer>

      {pendingNew > 0 && (
        <button className="new-pill" onClick={backToTop}>
          <ArrowUpIcon size={15} />
          新增 {pendingNew} 条资讯
        </button>
      )}

      {sheet && state && (
        <Sheet
          state={state}
          tab={sheet}
          onTab={setSheet}
          onClose={() => setSheet(null)}
          rail={{ activeSource: sourceId, onPickSource: pickSource, saved: savedItems, sourcesById, onUnsave: handlers.onToggleSaved }}
        />
      )}
    </div>
  )

  return (
    <>
      {list}
      {articleId && (
        <div className="reading-view" ref={reader} tabIndex={-1}>
          <Article key={articleId} id={articleId} />
        </div>
      )}
    </>
  )
}
