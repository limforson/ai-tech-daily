import type { SourceInfo } from '../../shared/types'
import { fmtClock, relative, weekday } from '../lib/time'
import { BookmarkIcon, CloseIcon, MoonIcon, RefreshIcon, SearchIcon, SourceIcon, SunIcon } from './Icons'

interface MastheadProps {
  now: Date
  updatedAt: string | null
  refreshing: boolean
  offline: boolean
  total: number
  newCount: number
  savedCount: number
  lastVisitAt: string | null
  sources: SourceInfo[]
  query: string
  onQuery: (value: string) => void
  onRefresh: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onOpenPanel: (panel: 'sources' | 'saved') => void
}

export function Masthead(props: MastheadProps) {
  const { updatedAt, refreshing, offline, total, newCount, savedCount, lastVisitAt, sources, query, onQuery, theme, now } = props
  const okCount = sources.filter((s) => s.state === 'ok').length
  const problem = sources.filter((s) => s.state === 'stale' || s.state === 'failed').length

  return (
    <header className="masthead">
      <div className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="AI 科技日报">
          <span className="seal seal-brand">智</span>
          <span className="brand-name">AI 科技日报</span>
          <span className="brand-sub">AI &amp; Tech Daily</span>
        </a>
        <div className="topbar-actions">
          <label className="search">
            <SearchIcon size={15} />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onQuery('')
              }}
              placeholder="搜索标题、摘要、来源"
              aria-label="搜索"
              autoComplete="off"
            />
            {query && (
              <button className="icon-btn" onClick={() => onQuery('')} aria-label="清除搜索">
                <CloseIcon size={14} />
              </button>
            )}
          </label>
          <button className="chip chip-mobile" onClick={() => props.onOpenPanel('sources')}>
            <SourceIcon size={15} />
            来源
            <b>
              {okCount}/{sources.length}
            </b>
          </button>
          <button className="chip chip-mobile" onClick={() => props.onOpenPanel('saved')}>
            <BookmarkIcon size={15} />
            稍后读
            {savedCount > 0 && <b>{savedCount}</b>}
          </button>
          <button className="icon-btn" onClick={props.onToggleTheme} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'} title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
            {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>
        </div>
      </div>

      <div className="dateline">
        <div className="dateline-day">
          <span className="day-numeral">{now.getDate()}</span>
          <span className="day-side">
            <span>
              {now.getFullYear()} 年 {now.getMonth() + 1} 月
            </span>
            <span>{weekday(now)}</span>
          </span>
        </div>
        <div className="dateline-status">
          <p className="status-line">
            {offline ? (
              <span className="status-bad">无法连接服务器，显示的是本页已加载的内容</span>
            ) : (
              <>
                <span className="status-key">最后更新</span>
                {updatedAt ? (
                  <>
                    <time>{relative(new Date(updatedAt), now)}</time>
                    <span className="status-sep">·</span>
                    <time>{fmtClock(new Date(updatedAt))}</time>
                  </>
                ) : (
                  <span>正在抓取第一批资讯…</span>
                )}
              </>
            )}
          </p>
          <p className="status-line">
            <span>
              共 <b>{total}</b> 条
            </span>
            <span className="status-sep">·</span>
            <span className={newCount ? 'status-accent' : ''}>
              自上次打开新增 <b>{newCount}</b> 条
            </span>
            {lastVisitAt && (
              <>
                <span className="status-sep">·</span>
                <span className="status-muted">上次打开 {relative(new Date(lastVisitAt), now)}</span>
              </>
            )}
          </p>
          <p className="status-line status-line-small">
            <button className="link-btn" onClick={() => props.onOpenPanel('sources')}>
              {sources.length} 个来源 · {okCount} 正常{problem ? ` · ${problem} 异常` : ''}
            </button>
            <span className="status-sep">·</span>
            <button className="link-btn" onClick={props.onRefresh} disabled={refreshing}>
              <RefreshIcon size={13} spinning={refreshing} />
              {refreshing ? '正在刷新' : '立即刷新'}
            </button>
          </p>
        </div>
      </div>
    </header>
  )
}

