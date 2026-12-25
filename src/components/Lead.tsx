import { articleLink } from '../lib/site'
import type { Item, SourceInfo } from '../../shared/types'
import { TOPIC_LABELS } from '../lib/types'
import { fmtClock, relative } from '../lib/time'

interface LeadProps {
  lead: Item
  rest: Item[]
  sources: Map<string, SourceInfo>
  now: Date
  isNew: (id: string) => boolean
  onRead: (id: string) => void
}

function sourceOf(item: Item, sources: Map<string, SourceInfo>) {
  return sources.get(item.sourceId)
}

export function Lead({ lead, rest, sources, now, isNew, onRead }: LeadProps) {
  const leadSource = sourceOf(lead, sources)
  return (
    <section className="lead" aria-label="今日头条与要闻">
      <article className="lead-main">
        <p className="kicker">
          <span className="seal">头条</span>
          <a href={leadSource?.home} target="_blank" rel="noopener noreferrer">
            {leadSource?.name ?? lead.sourceId}
          </a>
          <span className="meta-sep">·</span>
          <time>{relative(new Date(lead.publishedAt), now)}</time>
          <span className="meta-sep">·</span>
          <span>{TOPIC_LABELS[lead.topic]}</span>
          {leadSource?.state === 'stale' && <span className="tag tag-warn">缓存</span>}
        </p>
        <h2 className="lead-title">
          <a href={articleLink(lead.id)} target="_blank" rel="noopener noreferrer" onClick={() => onRead(lead.id)}>
            {lead.title}
          </a>
          {isNew(lead.id) && <span className="seal seal-new">新</span>}
        </h2>
        {lead.summary && <p className="lead-summary">{lead.summary}</p>}
      </article>

      <aside className="lead-side">
        <h2 className="side-title">要闻</h2>
        <ol className="lead-list">
          {rest.map((item, index) => {
            const source = sourceOf(item, sources)
            return (
              <li key={item.id}>
                <span className="lead-index">{String(index + 1).padStart(2, '0')}</span>
                <div className="lead-item">
                  <a href={articleLink(item.id)} target="_blank" rel="noopener noreferrer" onClick={() => onRead(item.id)}>
                    {item.title}
                    {isNew(item.id) && <span className="seal seal-new">新</span>}
                  </a>
                  <span className="lead-meta">
                    {source?.name ?? item.sourceId}
                    <span className="meta-sep">·</span>
                    {fmtClock(new Date(item.publishedAt))}
                    {source?.state === 'stale' && <span className="tag tag-warn">缓存</span>}
                  </span>
                </div>
              </li>
            )
          })}
        </ol>
      </aside>
    </section>
  )
}
