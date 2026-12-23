import { useCallback, useEffect, useRef, useState } from 'react'
import type { Boot, PollResponse } from './types'

declare global {
  interface Window {
    __BOOT__: Boot | null
  }
}

/** 轮询服务端：内容有变化才下发；抓取进行中时缩短间隔 */
export function useFeed() {
  const [data, setData] = useState<Boot | null>(() => window.__BOOT__)
  const [offline, setOffline] = useState(false)
  const dataRef = useRef(data)
  dataRef.current = data
  const busy = useRef(false)

  const poll = useCallback(async (): Promise<number> => {
    if (busy.current) return 2500
    busy.current = true
    try {
      const etag = dataRef.current?.state.updatedAt ?? ''
      const res = await fetch(`/api/state?etag=${encodeURIComponent(etag)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const json = (await res.json()) as PollResponse
      setOffline(false)
      if (json.changed) setData({ state: json.state, serverTime: json.serverTime })
      const current = json.changed ? json.state : dataRef.current?.state
      return current && (current.items.length === 0 || current.refreshing) ? 2500 : 30000
    } catch {
      setOffline(true)
      return 10000
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let alive = true
    const tick = async () => {
      if (!alive) return
      if (document.visibilityState === 'visible') {
        const next = await poll()
        if (alive) timer = setTimeout(tick, next)
      } else {
        timer = setTimeout(tick, 5000)
      }
    }
    // 回到页面时立刻刷新一次
    const onVisible = () => {
      if (document.visibilityState === 'visible' && timer) {
        clearTimeout(timer)
        void tick()
      }
    }
    void tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [poll])

  const refresh = useCallback(async () => {
    try {
      await fetch('/api/refresh', { method: 'POST' })
    } catch {
      setOffline(true)
    }
  }, [])

  /** 等待下一次轮询结果 */
  const sync = useCallback(() => poll(), [poll])

  return { data, offline, refresh, sync }
}

/** 让相对时间保持新鲜 */
export function useTicker(intervalMs = 30000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
