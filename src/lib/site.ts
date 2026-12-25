/** 调用 articleLink(文章标识) 生成站内链接，静态站点使用首页查询参数以支持直接访问。 */
export function articleLink(id: string) {
  const path = import.meta.env.MODE === 'pages' ? import.meta.env.BASE_URL : '/article'
  return path + '?id=' + encodeURIComponent(id)
}

/** 调用 await articleData(文章标识) 获取接口地址或对应的静态文件地址。 */
export async function articleData(id: string) {
  if (import.meta.env.MODE !== 'pages') return '/api/article?id=' + encodeURIComponent(id)
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id))
  const name = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
  return import.meta.env.BASE_URL + 'articles/' + name + '.json'
}
