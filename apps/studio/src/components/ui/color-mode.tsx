import { useTheme } from './theme-provider'
import { LuMoon, LuSun } from 'react-icons/lu'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from './button'

export function ColorModeButton({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()

  const toggle = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }

  return (
    <Button
      onClick={toggle}
      className={className}
      size="icon-sm"
      aria-label="Toggle color mode"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={resolvedTheme}
          initial={{ opacity: 0, rotate: -30 }}
          animate={{ opacity: 1, rotate: 0 }}
          exit={{ opacity: 0, rotate: 30 }}
          transition={{ duration: 0.1 }}
        >
          {resolvedTheme === 'dark' ? <LuMoon size={18} /> : <LuSun size={18} />}
        </motion.div>
      </AnimatePresence>
    </Button>
  )
}

export function useColorMode() {
  const { resolvedTheme, setTheme } = useTheme()
  return {
    colorMode: resolvedTheme,
    setColorMode: (mode: 'light' | 'dark') => setTheme(mode),
    toggleColorMode: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
  }
}

export function useColorModeValue<T>(light: T, dark: T) {
  const { resolvedTheme } = useTheme()
  return resolvedTheme === 'dark' ? dark : light
}