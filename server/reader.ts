import { lookup } from 'node:dns'
import { Agent, fetch } from 'undici'
import ipaddr from 'ipaddr.js'
import robots from 'robots-parser'
import { JSDOM, VirtualConsole } from 'jsdom'
import { Readability } from '@mozilla/readability'
import sanitize from 'sanitize-html'

/** 仅允许公网地址，拒绝内网、回环及映射地址。 */
function external(ip: string) {
  return ipaddr.process(ip).range() === 'unicast'
}

/** 在建立连接时校验实际解析结果，避免校验后再次解析到内网。 */
const agent = new Agent({ connect: {
  lookup(host, options, done) {
    lookup(host, { ...options, all: true }, (error, addresses) => {
      const valid = addresses?.filter(({ address }) => external(address))
      if (error || !valid?.length) return done(error || new Error('地址不可用'), '', 0)
      if (options.all) done(null, valid)
      else done(null, valid[0].address, valid[0].family)
    })
  },
} })

/** 对文章、重定向和图片的字面地址做协议、端口和地址检查。 */
function publicUrl(url: URL) {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  return /^https?:$/.test(url.protocol) && !url.username && !url.password && !url.port &&
    (!ipaddr.isValid(host) || external(host)) && !/localhost\.?$/.test(host)
}

/** 逐块读取解压后的响应，超过上限立即停止。 */
async function download(url: URL, signal: AbortSignal) {
  if (!publicUrl(url)) throw new Error('受限地址')
  const response = await fetch(url, { dispatcher: agent, signal, redirect: 'manual', headers: { 'user-agent': 'DailyReader/1.0' } })
  const chunks: Buffer[] = []
  let size = 0
  if (response.body) {
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > 4_000_000) throw new Error('页面过大')
      chunks.push(Buffer.from(chunk))
    }
  }
  const type = response.headers.get('content-type') || ''
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] || 'utf-8'
  return { response, type, body: new TextDecoder(charset).decode(Buffer.concat(chunks)) }
}

/** 同一站点的规则复用一小时。 */
const rules = new Map<string, { expires: number; policy: ReturnType<typeof robots> }>()
/** 逐跳检查抓取许可，不跟随未验证的重定向。 */
export async function readPage(address: string) {
  const signal = AbortSignal.timeout(12000)
  let url = new URL(address)
  for (let i = 0; i < 5; i++) {
    let rule = rules.get(url.origin)
    if (!rule || rule.expires < Date.now()) {
      const path = new URL('/robots.txt', url)
      const { response, body } = await download(path, signal)
      if (response.ok && /<html\b/i.test(body)) return ''
      if (!response.ok && ![404, 410].includes(response.status)) return ''
      rule = { expires: Date.now() + 3600000, policy: robots(path.href, response.ok ? body : '') }
      rules.set(url.origin, rule)
    }
    if (rule.policy.isDisallowed(url.href, 'DailyReader')) return ''
    const { response, body, type } = await download(url, signal)
    const location = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url)
      continue
    }
    if (!response.ok || !/text\/html|application\/xhtml/i.test(type) ||
      /noarchive|nosnippet/i.test(response.headers.get('x-robots-tag') || '')) return ''
    return extract(body, url.href, false)
  }
  return ''
}

/** extract(内容, 原文地址, 是否来自订阅正文)，仅输出允许的排版元素和安全图片。 */
export function extract(raw: string, url: string, feed: boolean): string {
  if (!raw || raw.length > 4_000_000 || /正在进行安全检测|verify you are human|禁止转载|不得转载|未经.{0,15}不得.{0,6}转载|登录后.{0,5}阅读|付费阅读|subscribe to (continue|read)|sign in to (continue|read)|"isAccessibleForFree"\s*:\s*"?false/i.test(raw)) return ''
  const dom = new JSDOM(raw, { url, virtualConsole: new VirtualConsole() })
  try {
    const doc = dom.window.document
    if (doc.querySelector('meta[name="robots" i][content*="nosnippet" i],meta[name="robots" i][content*="noarchive" i], [itemprop="isAccessibleForFree"][content="false"]')) return ''
    doc.querySelectorAll('nav,aside,footer,form,script,style,iframe,[hidden],.advertisement,.related-posts').forEach(node => node.remove())
    for (const img of doc.querySelectorAll('img')) {
      const src = img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('src')
      try {
        if (!src) throw new Error()
        const image = new URL(src, url)
        if (!publicUrl(image)) throw new Error()
        img.src = image.href
      } catch { img.remove() }
    }
    const article = feed ? doc.body.innerHTML : new Readability(doc, { charThreshold: 160, maxElemsToParse: 30000 }).parse()?.content
    if (!article) return ''
    const html = sanitize(article, {
      allowedTags: ['p','div','h2','h3','h4','h5','h6','figure','figcaption','img','ul','ol','li','strong','em','b','i','pre','code','blockquote','br','hr','table','thead','tbody','tr','th','td','sup','sub'],
      allowedAttributes: { img: ['src','alt','loading','referrerpolicy'] },
      allowedSchemes: ['http','https'],
      allowProtocolRelative: false,
      transformTags: { img: sanitize.simpleTransform('img', { loading: 'lazy', referrerpolicy: 'no-referrer' }) },
    })
    const text = sanitize(html, { allowedTags: [] }).trim()
    if (text.length < (feed ? 40 : 100) || /阅读全文|继续阅读|read more|continue reading|…$|\.\.\.$/i.test(text.slice(-32))) return ''
    return html
  } finally {
    dom.window.close()
  }
}
