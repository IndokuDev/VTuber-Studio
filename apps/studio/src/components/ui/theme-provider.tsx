import { createContext, useContext, useEffect, useState } from 'react'

type Theme = 'light' | 'dark' | 'system'
type ResolvedTheme = 'light' | 'dark'

interface ThemeContextType {
  theme: Theme
  resolvedTheme: ResolvedTheme
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'system',
  resolvedTheme: 'dark',
  setTheme: () => { },
})

interface ThemeProviderProps {
  children: React.ReactNode
  defaultTheme?: Theme
  initialTheme?: ResolvedTheme
}

function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme === 'system') {
    if (typeof window === 'undefined') return 'dark'
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return theme
}

function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement
  root.classList.remove('light', 'dark')
  root.classList.add(resolved)
  // Simpan resolved di cookie buat server
  document.cookie = `theme=${resolved};path=/;max-age=31536000;SameSite=Lax`
  // Simpan raw theme di localStorage buat client
  localStorage.setItem('theme-resolved', resolved)
}

export function ThemeProvider({ children, defaultTheme = 'system', initialTheme }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === 'undefined') return defaultTheme
    const cookie = document.cookie.match(/theme=([^;]+)/)?.[1] as ResolvedTheme
    if (cookie === 'light' || cookie === 'dark') return cookie
    return (localStorage.getItem('theme') as Theme) || defaultTheme
  })

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => {
    if (initialTheme) return initialTheme
    if (typeof window !== 'undefined') {
      const cookie = document.cookie.match(/theme=([^;]+)/)?.[1] as ResolvedTheme
      if (cookie === 'light' || cookie === 'dark') return cookie
      const saved = localStorage.getItem('theme-resolved') as ResolvedTheme
      if (saved) return saved
    }
    return resolveTheme(defaultTheme)
  })

  useEffect(() => {
    const resolved = resolveTheme(theme)
    applyTheme(resolved)
    setResolvedTheme(resolved)
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    if (theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e: MediaQueryListEvent) => {
      const resolved: ResolvedTheme = e.matches ? 'dark' : 'light'
      applyTheme(resolved)
      setResolvedTheme(resolved)
    }
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [theme])

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme)
  }

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}