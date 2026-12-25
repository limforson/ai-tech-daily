import { articleLink } from '../lib/site'
import type { FeedState, Item, SourceInfo } from '../../shared/types'
import { relative } from '../lib/time'
import { CloseIcon } from './Icons'

interface RailProps {
  sources: SourceInfo[]
  refreshing: boolean
  refreshMinutes: number
  activeSource: string | null
  onPickSource: (id: string | null) => void
  saved: Item[]
  sourcesById: Map<string, SourceInfo>
  onUnsave: (id: string) => void
}

const STATE_TEXT: Record<SourceInfo['state'], string> = {
  ok: '正常',
  stale: '缓存',
  failed: '失败',
  pending: '等待',
  fetching: '抓取中',
}

export function SourceList({ sources, activeSource, onPickSource }: Pick<RailProps, 'sources' | 'activeSource' | 'onPickSource'>) {
  return (
    <ul className="src-list">
      {sources.map((source) => {
        const active = activeSource === source.id
        return (
          <li key={source.id} className={`src${active ? ' is-active' : ''}`}>
            <button className="src-row" onClick={() => onPickSource(active ? null : source.id)} aria-pressed={active} title={source.state === 'stale' ? `抓取失败：${source.error ?? ''}。显示上次成功抓取的内容。` : `只看 ${source.name}`}>
              <span className={`dot dot-${source.state}`} aria-hidden="true" />
              <span className="src-name">{source.name}</span>
              <span className={`src-state src-state-${source.state}`}>
                {source.state === 'ok' ? (source.lastSuccessAt ? relative(new Date(source.lastSuccessAt), new Date()) : '') : STATE_TEXT[source.state]}
              </span>
              <span className="src-count">{source.itemCount}</span>
            </button>
            {(source.state === 'stale' || source.state === 'failed') && (
              <p className="src-note">
                {source.error ?? '抓取失败'}
                {source.state === 'stale' && source.lastSuccessAt ? `，显示 ${relative(new Date(source.lastSuccessAt), new Date())}的缓存` : ''}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function SavedList({ saved, sourcesById, onUnsave }: Pick<RailProps, 'saved' | 'sourcesById' | 'onUnsave'>) {
  if (saved.length === 0) return <p className="empty-note">还没有收藏。把鼠标移到资讯上，点星标即可稍后再读。</p>
  return (
    <ul className="saved-list">
      {saved.map((item) => (
        <li key={item.id} className="saved-item">
          <a href={articleLink(item.id)} target="_blank" rel="noopener noreferrer">
            {item.title}
          </a>
          <span className="saved-meta">
            {sourcesById.get(item.sourceId)?.name ?? item.sourceId}
            <button className="icon-btn" onClick={() => onUnsave(item.id)} aria-label="移出稍后读">
              <CloseIcon size={13} />
            </button>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function Rail(props: RailProps) {
  const { sources, refreshing, refreshMinutes } = props
  const ok = sources.filter((s) => s.state === 'ok').length
  const stale = sources.filter((s) => s.state === 'stale').length
  const failed = sources.filter((s) => s.state === 'failed').length
  return (
    <aside className="rail" aria-label="来源与稍后读">
      <section className="rail-box">
        <h2 className="side-title">
          来源
          <span className="side-sub">
            {ok} 正常
            {stale ? ` · ${stale} 缓存` : ''}
            {failed ? ` · ${failed} 失败` : ''}
          </span>
        </h2>
        <SourceList sources={sources} activeSource={props.activeSource} onPickSource={props.onPickSource} />
        <p className="rail-foot">
          {import.meta.env.MODE === 'pages' ? '随代码发布更新' : `每 ${refreshMinutes} 分钟自动抓取`}
          {refreshing ? '，正在抓取…' : ''}
        </p>
      </section>
      <section className="rail-box">
        <h2 className="side-title">
          稍后读
          <span className="side-sub">{props.saved.length} 条</span>
        </h2>
        <SavedList saved={props.saved} sourcesById={props.sourcesById} onUnsave={props.onUnsave} />
      </section>
    </aside>
  )
}

interface SheetProps {
  state: FeedState
  tab: 'sources' | 'saved'
  onTab: (tab: 'sources' | 'saved') => void
  onClose: () => void
  rail: Pick<RailProps, 'activeSource' | 'onPickSource' | 'saved' | 'sourcesById' | 'onUnsave'>
}

/** 手机端：来源与稍后读放进底部抽屉 */
export function Sheet({ state, tab, onTab, onClose, rail }: SheetProps) {
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label={tab === 'sources' ? '来源' : '稍后读'}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet">
        <div className="sheet-head">
          <div className="sheet-tabs">
            <button className={tab === 'sources' ? 'on' : ''} onClick={() => onTab('sources')}>
              来源
            </button>
            <button className={tab === 'saved' ? 'on' : ''} onClick={() => onTab('saved')}>
              稍后读 <b>{rail.saved.length}</b>
            </button>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <CloseIcon size={16} />
          </button>
        </div>
        <div className="sheet-body">
          {tab === 'sources' ? (
            <SourceList sources={state.sources} activeSource={rail.activeSource} onPickSource={rail.onPickSource} />
          ) : (
            <SavedList saved={rail.saved} sourcesById={rail.sourcesById} onUnsave={rail.onUnsave} />
          )}
        </div>
      </div>
    </div>
  )
}
