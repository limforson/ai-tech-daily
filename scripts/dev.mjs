// 开发模式：监听 TS 重新编译服务端、启动 API 服务（8787）与 Vite（5173，/api 转发到 8787）
import { spawn, spawnSync } from 'node:child_process'

/** 启动子进程，直接使用 npm 注入的本地命令路径。 */
const run = (label, command, args, env = {}) => {
  const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, ...env } })
  child.on('exit', (code) => {
    if (code !== null && code !== 0) console.error(`[dev] ${label} 已退出，退出码 ${code}`)
  })
  return child
}

/** 退出开发环境时关闭所有监听进程。 */
const stop = (children) => {
  for (const child of children) if (!child.killed) child.kill('SIGTERM')
  process.exit(0)
}

console.log('[dev] 编译服务端…')
// 两次编译共享增量记录，避免监听启动时重写服务端文件触发重复抓取。
const compilerArgs = ['-p', 'tsconfig.server.json', '--incremental', '--tsBuildInfoFile', 'dist-server/dev.tsbuildinfo']
const built = spawnSync('tsc', compilerArgs, { stdio: 'inherit' })
if (built.status !== 0) process.exit(built.status ?? 1)

const children = [
  run('tsc', 'tsc', [...compilerArgs, '--watch', '--preserveWatchOutput']),
  run('api', 'node', ['--watch', 'dist-server/server/index.js'], { PORT: '8787' }),
  run('vite', 'vite', []),
]

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(children))
