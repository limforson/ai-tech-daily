/** 文本清洗：HTML 转纯文本、摘要截断、链接清理 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  middot: '·',
  copy: '©',
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X'
      const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (!Number.isFinite(code) || code > 0x10ffff) return whole
      try {
        return String.fromCodePoint(code)
      } catch {
        return whole
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole
  })
}

/** 去掉标签，保留可读文本 */
export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
}

export function collapse(text: string): string {
  return text.replace(/[\s\u00a0\u3000]+/g, ' ').trim()
}

export function toText(html: string): string {
  return collapse(stripHtml(html))
}

/** 按字符截断，中英文混排下保持大致等长 */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  // 英文尽量在空格处断开；中文没有空格就直接截断
  const body = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut
  return body.replace(/[\s,，、;；:：(-]+$/, '') + '…'
}

/** 去掉跟踪参数和 RSS 附加参数 */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(url)
    const keep = [...u.searchParams.entries()].filter(([k]) => !/^(utm_|spm$|f$|from$|source$)/i.test(k))
    u.search = ''
    for (const [k, v] of keep) u.searchParams.append(k, v)
    u.hash = ''
    return u.toString()
  } catch {
    return url.trim()
  }
}

/** 去掉 XML 里不允许出现的控制字符 */
export function sanitizeXml(xml: string): string {
  // eslint-disable-next-line no-control-regex
  return xml.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
}
