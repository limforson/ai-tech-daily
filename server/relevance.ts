import type { SourceConfig } from '../shared/types.js'

/** 两个平台共同排除的假设、求职与个人随笔。 */
const personal = /假如|假设|倘若|穿越回|财富自由|年终奖|加班|失业|求职|面试|转型路线|职场|年度总结|年终总结|写给.{0,15}的信|一封信|回不去了|依然很忙|大事件复盘/

/** 知乎需同时出现具体科技领域或主体，以及可辨认的新闻事件。 */
const technology = /\b(?:llms?|gpt\w*|chatgpt|claude|openai|anthropic|gemini|deepseek|qwen|nvidia|gpu|cpu|iphone|ipad|macbook|android|ios|windows|harmonyos|spacex)\b|AI\s*(?:模型|芯片|产品|平台|应用|助手|编程|训练|算力|监管|公司|实验室)|人工智能|大模型|智能体|智谱|通义千问|芯片|半导体|光刻机|台积电|英伟达|显卡|处理器|机器人|自动驾驶|智能驾驶|智能眼镜|量子计算|操作系统|鸿蒙|卫星互联网|云计算|数据中心|编程语言|开源软件|智能手机|折叠屏|脑机接口/i
/** 事件词与科技领域共同判断，不用提问语气作为入选条件。 */
const newsEvent = /发布|推出|上线|开放|开源|更新|升级|首发|首款|量产|停产|上市|开售|下架|召回|突破|获批|宣布|披露|被曝|实测|评测|融资|收购|并购|签约|禁令|制裁|起诉|被诉|泄露|漏洞|宕机|故障|降价|涨价|财报|营收|裁员|投产|交付|停售|停服|训练数据|完成训练|发射/

/** 掘金分类仅作初筛；标题还需说明具体技术对象和实际做了什么。 */
const engineering = /\b(?:agents?|llms?|mcp|gpt\w*|codex|claude|gemini|copilot|rag|token[s]?|vue|react|angular|svelte|vite|webpack|rspack|css|html|javascript|typescript|node|flutter|android|ios|java|spring\w*|python|rust|go|golang|kotlin|swift|docker|k8s|kubernetes|linux|git|redis|mysql|postgresql|sql|kafka|rabbitmq|rocketmq|websocket|http[s]?|grpc|wasm|api|sdk|gpu|three\.js|cesium|sast)\b|智能体|大模型|开源模型|AI\s*(?:编程|应用|工程|推理|模型)|安全审计|工作台|代码生成|调试器|编程语言|算法|前端框架|开源项目|模型推理|浏览器推理|微服务|多机集群|数据库|分布式|缓存|消息队列|中间件|组件|前端|后端|编译器|操作系统|可视化|知识库|神经网络|工具链|开发框架|机器学习|深度学习|显存|上下文|渲染引擎|代码审计/i
/** 实现方法、技术分析或可验证的性能结果。 */
const practice = /源码|实现|原理|解析|剖析|架构|底层|机制|设计模式|实战|实践|实测|评测|压测|基准测试|性能|优化|调优|重构|搭建|搭了|做了[一个套]|构建|部署|落地|排查|排障|故障|复现|修复|踩坑|迁移|工程化|选型|完整方案|断线重连|幂等|并发|渲染|吞吐|延迟|耗时|召回率?|内存|显存|微调|量化|推理|训练流程|事件驱动|为什么.{0,12}设计|(?:降低|减少|压缩|压掉|提升|节省).{0,8}\d+%|(?:技巧|教程|指南)/
/** 明确的版本号或发布动作，仍需技术对象匹配。 */
const release = /正式发布|发布|开源|上线|新版本|版本更新|重磅更新|升级到|\b[a-z][\w.-]*\s+v?\d+\.\d+(?:\.\d+)?\b/i

/** 调用 isRelevant(type, title) 判断榜单条目。抓取和旧缓存读取共用同一规则，其他来源直接通过。 */
export function isRelevant(type: SourceConfig['type'], title: string): boolean {
  if (type !== 'zhihu' && type !== 'juejin') return true
  const text = title.normalize('NFKC').trim()
  if (personal.test(text) || /综艺|电视剧|影视剧|电影票房|大结局|追星|娱乐圈/.test(text)) return false
  if (type === 'zhihu') return technology.test(text) && newsEvent.test(text)
  return engineering.test(text) && (practice.test(text) || release.test(text))
}
