import { articleLink } from '../lib/site'
import { useEffect, useRef, useState } from 'react'
import type { Item, SourceInfo, Topic } from '../../shared/types'
import { TOPIC_LABELS, TOPIC_ORDER } from '../lib/types'
import { dayLabel, fmtClock, relative, weekday } from '../lib/time'
import { ArrowRightIcon, CheckIcon, CloseIcon, StarIcon } from './Icons'

export interface RowHandlers {
  isNew: (id: string) => boolean
  isRead: (id: string) => boolean
  isSaved: (id: string) => boolean
  onRead: (id: string) => void
  onToggleRead: (id: string) => void
  onToggleSaved: (id: string) => void
  onPickSource: (id: string) => void
}

interface TimelineProps extends RowHandlers {
  items: Item[]
  sources: Map<string, SourceInfo>
  now: Date
}

function groupByDay(items: Item[], now: Date) {
  const groups: { label: string; month: number; day: number; weekday: string; items: Item[] }[] = []
  for (const item of items) {
    const date = new Date(item.publishedAt)
    const last = groups[groups.length - 1]
    if (last && last.day === date.getDate() && last.month === date.getMonth()) last.items.push(item)
    else groups.push({ label: dayLabel(date, now), month: date.getMonth() + 1, day: date.getDate(), weekday: weekday(date), items: [item] })
  }
  return groups
}

export function Timeline({ items, sources, now, ...handlers }: TimelineProps) {
  const [limit, setLimit] = useState(120)
  const sentinel = useRef<HTMLDivElement | null>(null)
  useEffect(() => setLimit(120), [items.length > 0 ? items[0].id : ''])

  useEffect(() => {
    if (!sentinel.current || limit >= items.length) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setLimit((value) => value + 120)
    })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [limit, items.length])

  const groups = groupByDay(items, now)
  let shown = 0

  return (
    <div className="timeline">
      {groups.map((group) => {
        const visible = group.items.filter(() => shown < limit).length
        shown += visible
        if (visible === 0) return null
        return (
          <section key={`${group.month}-${group.day}`} className="day-group">
            <h2 className="day-head">
              <span className="day-name">{group.label}</span>
              <span className="day-date">
                {group.month} 月 {group.day} 日 · {group.weekday}
              </span>
              <span className="day-rule" />
              <span className="day-count">{group.items.length} 条</span>
            </h2>
            {group.items.slice(0, visible).map((item) => (
              <ItemRow key={item.id} item={item} source={sources.get(item.sourceId)} now={now} {...handlers} />
            ))}
          </section>
        )
      })}
      {shown < items.length && (
        <div ref={sentinel} className="load-more">
          正在载入更多…
        </div>
      )}
    </div>
  )
}

interface ItemRowProps extends RowHandlers {
  item: Item
  source: SourceInfo | undefined
  now: Date
}

function ItemRow({ item, source, now, isNew, isRead, isSaved, onRead, onToggleRead, onToggleSaved, onPickSource }: ItemRowProps) {
  const fresh = isNew(item.id)
  const read = isRead(item.id)
  const saved = isSaved(item.id)
  return (
    <article className={`row${fresh ? ' is-new' : ''}${read ? ' is-read' : ''}${saved ? ' is-saved' : ''}`}>
      <time className="row-time" dateTime={item.publishedAt}>
        {fmtClock(new Date(item.publishedAt))}
      </time>
      <div className="row-body">
        <p className="row-meta">
          {fresh && <span className="seal seal-new">新</span>}
          <button className="row-source" onClick={() => onPickSource(item.sourceId)} title={`只看 ${source?.name ?? item.sourceId}`}>
            {source?.name ?? item.sourceId}
          </button>
          <span className="meta-sep">·</span>
          <time dateTime={item.publishedAt}>{relative(new Date(item.publishedAt), now)}</time>
          <span className="meta-sep">·</span>
          <span className="row-topic">{TOPIC_LABELS[item.topic]}</span>
          {source?.state === 'stale' && (
            <span className="tag tag-warn" title={`该来源暂时抓取失败（${source.error ?? '未知原因'}），显示的是上次成功抓取的内容`}>
              缓存
            </span>
          )}
        </p>
        <h3 className="row-title">
          <a href={articleLink(item.id)} target="_blank" rel="noopener noreferrer" onClick={() => onRead(item.id)}>
            {item.title}
          </a>
          <ArrowRightIcon size={15} className="row-arrow" />
        </h3>
        {item.summary && <p className="row-summary">{item.summary}</p>}
      </div>
      <div className="row-actions">
        <button
          className={saved ? 'on' : ''}
          onClick={() => onToggleSaved(item.id)}
          aria-pressed={saved}
          aria-label={saved ? '移出稍后读' : '加入稍后读'}
          title={saved ? '移出稍后读' : '加入稍后读'}
        >
          <StarIcon size={16} filled={saved} />
        </button>
        <button
          className={read ? 'on' : ''}
          onClick={() => onToggleRead(item.id)}
          aria-pressed={read}
          aria-label={read ? '标为未读' : '标为已读'}
          title={read ? '标为未读' : '标为已读'}
        >
          <CheckIcon size={16} />
        </button>
      </div>
    </article>
  )
}

interface FilterBarProps {
  topic: Topic | 'all'
  onTopic: (topic: Topic | 'all') => void
  counts: Record<string, number>
  source: SourceInfo | null
  onClearSource: () => void
  onlyNew: boolean
  onOnlyNew: (value: boolean) => void
  newCount: number
  savedOnly: boolean
  onSavedOnly: (value: boolean) => void
  savedCount: number
  onMarkAllRead: () => void
  resultCount: number
  filtered: boolean
  query: string
  onClearFilters: () => void
}

export function FilterBar(props: FilterBarProps) {
  const tabs: (Topic | 'all')[] = ['all', ...TOPIC_ORDER]
  return (
    <div className="filterbar">
      <div className="tabs" role="tablist">
        {tabs.map((id) => (
          <button key={id} role="tab" aria-selected={props.topic === id} className={props.topic === id ? 'on' : ''} onClick={() => props.onTopic(id)}>
            {id === 'all' ? '全部' : TOPIC_LABELS[id]}
            <span className="tab-count">{props.counts[id] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="filter-tools">
        {props.source && (
          <button className="chip on" onClick={props.onClearSource} title="取消来源筛选">
            {props.source.name}
            <CloseIcon size={13} />
          </button>
        )}
        <button className={`chip${props.onlyNew ? ' on' : ''}`} aria-pressed={props.onlyNew} onClick={() => props.onOnlyNew(!props.onlyNew)} disabled={props.newCount === 0 && !props.onlyNew}>
          只看新
          <b>{props.newCount}</b>
        </button>
        <button className={`chip${props.savedOnly ? ' on' : ''}`} aria-pressed={props.savedOnly} onClick={() => props.onSavedOnly(!props.savedOnly)} disabled={props.savedCount === 0 && !props.savedOnly}>
          稍后读
          <b>{props.savedCount}</b>
        </button>
        <button className="text-btn" onClick={props.onMarkAllRead} disabled={props.newCount === 0}>
          全部已读
        </button>
      </div>
      {props.filtered && (
        <p className="result-line">
          {props.query ? `“${props.query}” 的搜索结果` : '筛选结果'} {props.resultCount} 条
          <button className="link-btn" onClick={props.onClearFilters}>
            清除筛选
          </button>
        </p>
      )}
    </div>
  )
}
