import { useCallback, useEffect, useState } from 'react'
import type { Prefs } from './types'

const KEY = 'aitd:prefs:v1'

const DEFAULTS: Prefs = { theme: 'light', readIds: [], savedIds: [], seenIds: [], visited: false, lastVisitAt: null }

/** 跟随 index.html 里预先设定的主题（系统偏好） */
function initialTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<Prefs>
    return { ...DEFAULTS, theme: initialTheme(), ...parsed }
  } catch {
    return DEFAULTS
  }
}

function savePrefs(prefs: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // 存储空间不足时忽略，本次会话内仍然可用
  }
}

export function usePrefs(): [Prefs, (update: (prev: Prefs) => Prefs) => void] {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)

  useEffect(() => savePrefs(prefs), [prefs])
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
  }, [prefs.theme])

  const update = useCallback((fn: (prev: Prefs) => Prefs) => setPrefs((prev) => fn(prev)), [])
  return [prefs, update]
}

export function toSet(ids: string[]): Set<string> {
  return new Set(ids)
}
