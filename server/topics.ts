import type { Topic } from '../shared/types.js'

/** 话题关键词：命中标题记 3 分，命中摘要记 1 分 */
const KEYWORDS: Record<Exclude<Topic, 'other'>, RegExp> = {
  model:
    /\b(llms?|gpt|chatgpt|claude|gemini|llama|deepseek|qwen|kimi|glm|mistral|openai|anthropic|deepmind|xai|transformers?|fine-?tun\w*|embeddings?|inference|reasoning models?|context window|benchmarks?|weights|agents?|agentic|copilot|chatbots?)\b|大?模型|智能体|语料|微调|推理能力|上下文|基准测试|多模态|文心|通义|智谱|豆包|混元/i,
  product:
    /\b(launch\w*|releas\w*|roll(s|ed)? out|introduc\w*|unveil\w*|beta|apps?|features?|updates?|ios|android|windows|macos|chrome|safari|extension|plugins?|desktop|mobile|redesign|products?)\b|发布会|上线|推出|发布|新功能|客户端|重磅更新|体验版|测试版|正式版|产品/i,
  startup:
    /\b(fund\w*|raises?|raised|acquir\w*|acquisition|merger|valuation|startup|founders?|ceo|ipo|spac|layoffs?|revenue|profit|billion|million|series [a-z]|venture|investors?)\b|融资|收购|并购|估值|创业|创始人|上市|裁员|营收|亿元|美元|投资|入股|独家|押注/i,
  hardware:
    /\b(chips?|gpus?|cpus?|nvidia|amd|intel|qualcomm|tsmc|arm|snapdragon|exynos|iphones?|ipad|galaxy|macbook|laptops?|earbuds?|headsets?|robots?|robotics|drones?|cars?|vehicles?|batter\w+|displays?|screens?|wearables?|smartwatch|headphones?)\b|芯片|显卡|处理器|英伟达|台积电|手机|笔记本|耳机|硬件|机器人|无人机|智能汽车|摄像头|电池|屏幕|显卡|穿戴|主机|存储/i,
  opinion:
    /\b(why|how i|the case (for|against)|opinion|analysis|thoughts on|lessons|reflect\w*|in defense of|we need|we should|is (not|no) the|against)\b|为什么|为何|如何看待|观点|评论|反思|解读|思考|启示|意味着|周刊|聊聊/i,
}

export const TOPICS: { id: Topic; label: string }[] = [
  { id: 'model', label: 'AI 模型' },
  { id: 'product', label: '产品' },
  { id: 'startup', label: '创业' },
  { id: 'hardware', label: '硬件' },
  { id: 'opinion', label: '观点' },
  { id: 'other', label: '其他' },
]

export function classifyTopic(title: string, summary: string, hint?: Topic): Topic {
  const scores: Partial<Record<Topic, number>> = {}
  if (hint) scores[hint] = 2
  for (const topic of Object.keys(KEYWORDS) as (keyof typeof KEYWORDS)[]) {
    const re = KEYWORDS[topic]
    let score = scores[topic] ?? 0
    if (re.test(title)) score += 3
    if (summary && re.test(summary)) score += 1
    scores[topic] = score
  }
  let best: Topic = 'other'
  let bestScore = 0
  for (const topic of Object.keys(scores) as Topic[]) {
    if ((scores[topic] as number) > bestScore) {
      best = topic
      bestScore = scores[topic] as number
    }
  }
  return best
}
