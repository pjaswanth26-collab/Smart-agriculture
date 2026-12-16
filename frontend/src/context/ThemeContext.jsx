import React, { createContext, useContext, useEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'agronexa_theme'
const BANDWIDTH_STORAGE_KEY = 'agronexa_low_bandwidth'

const ThemeContext = createContext({
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => {},
  cycleTheme: () => {},
  lowBandwidth: false,
  setLowBandwidth: () => {},
})

function getSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
  })

  const [systemTheme, setSystemTheme] = useState(getSystemTheme)
  const [lowBandwidth, setLowBandwidthState] = useState(
    () => localStorage.getItem(BANDWIDTH_STORAGE_KEY) === 'true',
  )

  useEffect(() => {
    if (!window.matchMedia) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (e) => setSystemTheme(e.matches ? 'dark' : 'light')
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  const resolvedTheme = theme === 'system' ? systemTheme : theme

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.dataset.theme = resolvedTheme
  }, [resolvedTheme])

  const setTheme = (nextTheme) => {
    setThemeState(nextTheme)
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
  }

  const cycleTheme = () => {
    const order = ['light', 'dark', 'system']
    const next = order[(order.indexOf(theme) + 1) % order.length]
    setTheme(next)
  }

  const setLowBandwidth = (enabled) => {
    const boolVal = Boolean(enabled)
    setLowBandwidthState(boolVal)
    localStorage.setItem(BANDWIDTH_STORAGE_KEY, String(boolVal))
  }

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, setTheme, cycleTheme, lowBandwidth, setLowBandwidth }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
