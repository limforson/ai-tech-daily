import type { Item } from '../../shared/types'

const AI_WORDS = /\b(ai|llm|gpt|claude|gemini|openai|anthropic|deepmind|agent|model|nvidia|chip|robot)\b|人工智能|大?模型|智能体|机器人|芯片|英伟达/i

/** 编辑权重打分：来源权重 + 新鲜度 + AI 相关度 */
function score(item: Item, sourceWeight: number, now: number): number {
  const hours = (now - new Date(item.publishedAt).getTime()) / 3600_000
  const fresh = hours < 3 ? 8 : hours < 8 ? 5 : hours < 24 ? 2 : 0
  const ai = AI_WORDS.test(`${item.title} ${item.summary}`) ? 4 : 0
  const popularity = /热度 (\d+) 分/.exec(item.summary)?.[1] ?? '0'
  return sourceWeight * 10 + fresh + ai + Math.min(6, Number(popularity) / 20)
}

/** 选出头条与要闻（来源互不重复） */
export function pickLead(items: Item[], weights: Map<string, number>, now: number): { lead: Item | null; rest: Item[] } {
  const horizon = now - 36 * 3600_000
  const candidates = items
    .filter((item) => new Date(item.publishedAt).getTime() >= horizon)
    .map((item) => ({ item, score: score(item, weights.get(item.sourceId) ?? 1, now) }))
    .sort((a, b) => b.score - a.score)
  const lead = candidates[0]?.item ?? items[0] ?? null
  if (!lead) return { lead: null, rest: [] }
  const used = new Set([lead.sourceId])
  const rest: Item[] = []
  for (const { item } of candidates) {
    if (item.id === lead.id || used.has(item.sourceId)) continue
    used.add(item.sourceId)
    rest.push(item)
    if (rest.length === 4) break
  }
  return { lead, rest }
}
