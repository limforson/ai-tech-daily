# AI 科技日报 · AI & Tech Daily

聚合中英文科技资讯，按头条和时间线阅读。点击标题在当前标签页打开本站详情，点击正文上方的来源名称访问原文，按 / 聚焦搜索，按 Esc 清空搜索。可按来源、分类、新增和稍后读组合筛选。阅读记录、稍后读和主题保存在当前浏览器，稍后读仅显示仍在聚合列表中的文章。

## 本地开发

使用 Node.js 22.19.0 或更高版本和 npm。在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 http://localhost:5173 ，以 Vite 实际输出为准。开发环境将 /api 转发到 8787 端口。首次启动会分批抓取，已有内容会陆续显示。按 Ctrl+C 停止服务。

## 检查和运行

- `npm run typecheck` 检查前端类型。
- `npm run build` 构建前端并编译服务端。
- `npm run serve` 使用已构建文件启动服务，默认地址为 http://localhost:4173 。
- `npm start` 先构建再启动。运行时保留 config、dist、dist-server 及生产依赖。

## 来源和缓存

编辑 config/sources.json 后重启服务。每个来源需提供唯一 id、名称 name、抓取地址 url 和主页 home。RSS 和 Atom 使用 rss 类型，新闻列表使用 html 类型并参考 Anthropic 的 linkPrefix 配置。maxItems 默认 30。

服务端读取进程环境变量。可用 `REFRESH_MINUTES=15 npm start` 调整刷新间隔。

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| PORT | 4173 | 服务端端口，开发脚本固定为 8787 |
| REFRESH_MINUTES | 10 | 自动刷新间隔，最短 1 分钟 |
| FETCH_TIMEOUT_SECONDS | 20 | 单个来源抓取总超时秒数 |
| DATA_DIR | data | 缓存目录，需要写入权限 |
| PROXY_URL | HTTPS_PROXY 或 https_proxy | 直连失败时尝试的代理地址 |

若部分来源失败，可在来源面板查看状态。服务会沿用该来源上次成功的缓存。检查网络、代理和源地址后点「立即刷新」。GET /api/state 可查看条目和抓取状态，POST /api/refresh 触发后台刷新。刷新接口未设鉴权，公开部署前建议限制访问频率。

## 站内阅读

后台逐篇处理当前资讯，任务间隔 2 秒。打开详情会优先处理该篇，正在执行的任务会先完成。优先提取订阅正文，缺失时直连公开网页，正文抓取不使用订阅代理。每次网页抓取最多等待 12 秒。正文保留段落、标题、图片和列表，图片仍由原站提供。

正文缓存位于 DATA_DIR 下的 articles 目录，成功保留 24 小时，失败保留 30 分钟。文章离开当前资讯列表后，详情链接不再可用。遇到访问限制、明确禁止转载、解析失败等情况，页面展示可用摘要和原文入口。自动检测无法判定所有转载限制，公开发布前请核实来源授权。

## GitHub Pages

[在线阅读](https://limforson.github.io/ai-tech-daily/)

推送到 main 后，GitHub Actions 重新抓取资讯并发布 dist。没有定时任务，页面上的刷新按钮只读取最新发布的内容。构建期间上一版本仍可访问，全部来源都没有可用资讯时停止发布。

执行 `npm run build:pages` 可生成静态版本。部署路径为 /ai-tech-daily/，首页读取 state.json，详情通过查询参数打开并加载 articles 目录中的单篇文件。静态站点无法实时补抓正文，图片由来源站点提供。
