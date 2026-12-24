// 开发模式：监听 TS 重新编译服务端、启动 API 服务（8787）与 Vite（5173，/api 转发到 8787）
import { spawn, spawnSync } from 'node:child_process'

const run = (label, command, args, env = {}) => {
  const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, ...env } })
  child.on('exit', (code) => {
    if (code !== null && code !== 0) console.error(`[dev] ${label} 已退出，退出码 ${code}`)
  })
  return child
}

const stop = (children) => {
  for (const child of children) if (!child.killed) child.kill('SIGTERM')
  process.exit(0)
}

console.log('[dev] 编译服务端…')
const built = spawnSync('npx', ['tsc', '-p', 'tsconfig.server.json'], { stdio: 'inherit' })
if (built.status !== 0) process.exit(built.status ?? 1)

const children = [
  run('tsc', 'npx', ['tsc', '-p', 'tsconfig.server.json', '--watch', '--preserveWatchOutput']),
  run('api', 'node', ['--watch', 'dist-server/index.js'], { PORT: '8787' }),
  run('vite', 'npx', ['vite']),
]

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(children))
