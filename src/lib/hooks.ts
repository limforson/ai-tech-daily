import { useCallback, useEffect, useRef, useState } from 'react'
import type { Boot, PollResponse } from './types'

declare global {
  interface Window {
    __BOOT__: Boot | null
  }
}

/** 轮询服务端：内容有变化才下发；抓取进行中时缩短间隔 */
export function useFeed(paused = false) {
  // 阅读时暂停刷新并忽略在途响应，防止返回时列表被重新排序。
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const [data, setData] = useState<Boot | null>(() => window.__BOOT__)
  const [offline, setOffline] = useState(false)
  const dataRef = useRef(data)
  dataRef.current = data
  // 手动刷新后重新安排轮询，避免沿用空闲时的 30 秒等待。
  const [revision, setRevision] = useState(0)
  const busy = useRef(false)

  const poll = useCallback(async (): Promise<number> => {
    if (pausedRef.current) return 5000
    if (busy.current) return 2500
    busy.current = true
    try {
      const etag = dataRef.current?.state.updatedAt ?? ''
      const pages = import.meta.env.MODE === 'pages'
      const res = await fetch(pages ? import.meta.env.BASE_URL + 'state.json' : `/api/state?etag=${encodeURIComponent(etag)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const json = (await res.json()) as PollResponse
      if (pausedRef.current) return 5000
      setOffline(false)
      if (json.changed && (!pages || json.state.updatedAt !== etag)) setData({ state: json.state, serverTime: json.serverTime })
      const current = json.changed ? json.state : dataRef.current?.state
      return (json.changed ? current?.refreshing : json.refreshing) ? 2500 : 30000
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
      timer = undefined
      if (!alive) return
      if (document.visibilityState === 'visible') {
        const next = await poll()
        if (alive && (import.meta.env.MODE !== 'pages' || next !== 30000)) timer = setTimeout(tick, next)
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
  }, [poll, revision])

  const refresh = useCallback(async () => {
    try {
      if (import.meta.env.MODE === 'pages') {
        setRevision((value) => value + 1)
        return
      }
      const response = await fetch('/api/refresh', { method: 'POST' })
      if (!response.ok) throw new Error(String(response.status))
      setRevision((value) => value + 1)
    } catch {
      setOffline(true)
    }
  }, [])

  return { data, offline, refresh }
}

/** 让相对时间保持新鲜 */
export function useTicker(intervalMs = 30000, paused = false): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (paused) return
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs, paused])
  return now
}
