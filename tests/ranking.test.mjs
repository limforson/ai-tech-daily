// 先运行 tsc -p tsconfig.server.json，再执行 node --test tests/ranking.test.mjs。
import test from 'node:test'
import assert from 'node:assert/strict'
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from 'undici'
import { isRelevant } from '../dist-server/server/relevance.js'
import { fetchSource } from '../dist-server/server/feed.js'

test('知乎同时要求科技主题和事件，排除假设、娱乐及职场', () => {
  for (const title of ['英伟达发布新一代 GPU', 'Anthropic 被曝使用版权书籍训练 AI', 'AI 芯片企业完成融资']) {
    assert.ok(isRelevant('zhihu', title), title)
  }
  for (const title of ['京东年终奖计划曝光', '假如 GPT 发布于十年前', '综艺大结局用 AI 制作并上线', 'AI 时代如何选择职业', '为什么手机充不满电']) {
    assert.equal(isRelevant('zhihu', title), false, title)
  }
})

test('掘金保留实战、技术分析和发布，其他来源不受影响', () => {
  for (const title of ['深入 Vue 源码解析', 'Redis 性能压测', '消息队列幂等实战', 'Rstest 1.0 发布：用 Rspack 加速测试']) {
    assert.ok(isRelevant('juejin', title), title)
  }
  for (const title of ['AI 写代码越来越快，为什么我们依然很忙？', 'AI 时代的生活技巧', '写了四年 Rust，我感觉回不去了', '大厂前端面试指南']) {
    assert.equal(isRelevant('juejin', title), false, title)
    assert.ok(isRelevant('rss', title))
  }
})

test('有效榜单允许零条，异常响应仍报错，先筛选再限额并保留长编号', async (t) => {
  const original = getGlobalDispatcher()
  const mock = new MockAgent()
  mock.disableNetConnect()
  setGlobalDispatcher(mock)
  t.after(async () => {
    setGlobalDispatcher(original)
    await mock.close()
  })
  const source = { id: 'zhihu', type: 'zhihu', url: 'https://example.org/hot', maxItems: 1 }
  /** 用模拟榜单调用真实抓取入口，不访问外部网络。 */
  const load = (data) => {
    mock.get('https://example.org').intercept({ path: '/hot' }).reply(200, { data })
    return fetchSource(source, { previous: new Map(), feeds: new Map(), timeoutMs: 1000, proxyUrl: '' })
  }
  const ignored = { target: { type: 'question', title: '今晚吃什么', url: '/questions/1' } }
  assert.deepEqual(await load([ignored]), [])
  await assert.rejects(load([{}]), { kind: 'empty' })
  await assert.rejects(load(null), { kind: 'parse' })
  const [article] = await load([ignored, { target: { type: 'question', title: '英伟达发布新显卡', url: '/questions/2119751514507964566' } }])
  assert.equal(article.url, 'https://www.zhihu.com/question/2119751514507964566')
})
