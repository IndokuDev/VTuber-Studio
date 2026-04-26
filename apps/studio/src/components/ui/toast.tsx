import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading'
export type ToastPosition =
  | 'top-left' | 'top-center' | 'top-right'
  | 'bottom-left' | 'bottom-center' | 'bottom-right'

export interface ToastData {
  id?: string
  type?: ToastType
  title: string
  description?: string
  duration?: number
  icon?: React.ReactNode
  iconSize?: number
  position?: ToastPosition
  action?: {
    label: string
    onClick: () => void
  }
}

export interface Toast extends ToastData {
  id: string
}

interface ToastContextType {
  toasts: Toast[]
  toast: (data: ToastData) => string
  success: (data: Omit<ToastData, 'type'>) => string
  error: (data: Omit<ToastData, 'type'>) => string
  warning: (data: Omit<ToastData, 'type'>) => string
  info: (data: Omit<ToastData, 'type'>) => string
  loading: (data: Omit<ToastData, 'type'>) => string
  dismiss: (id?: string) => void
  dismissAll: () => void
  update: (id: string, data: Partial<ToastData>) => void
  isVisible: (id: string) => boolean
  promise: <T>(
    promise: Promise<T>,
    options: {
      loading: Omit<ToastData, 'type'>
      success: (data: T) => Omit<ToastData, 'type'>
      error: (err: unknown) => Omit<ToastData, 'type'>
    }
  ) => Promise<T>
}

const ToastContext = createContext<ToastContextType | null>(null)

const positionStyles: Record<ToastPosition, string> = {
  'top-left': 'top-4 left-4 items-start',
  'top-center': 'top-4 left-1/2 -translate-x-1/2 items-center',
  'top-right': 'top-4 right-4 items-end',
  'bottom-left': 'bottom-4 left-4 items-start',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2 items-center',
  'bottom-right': 'bottom-4 right-4 items-end',
}

function getVariants(position: ToastPosition) {
  const isTop = position.startsWith('top')
  const isLeft = position.endsWith('left')
  const isRight = position.endsWith('right')
  let x = 0
  if (isLeft) x = -20
  if (isRight) x = 20
  return {
    initial: { opacity: 0, y: isTop ? -16 : 16, x, scale: 0.95 },
    animate: { opacity: 1, y: 0, x: 0, scale: 1 },
    exit: { opacity: 0, y: isTop ? -12 : 12, x, scale: 0.95 },
  }
}

const defaultIcons: Record<ToastType, (size: number) => React.ReactNode> = {
  success: (size) => <CircleCheckIcon style={{ width: size, height: size }} className="text-green-500 shrink-0" />,
  error: (size) => <OctagonXIcon style={{ width: size, height: size }} className="text-red-500 shrink-0" />,
  warning: (size) => <TriangleAlertIcon style={{ width: size, height: size }} className="text-yellow-500 shrink-0" />,
  info: (size) => <InfoIcon style={{ width: size, height: size }} className="text-blue-500 shrink-0" />,
  loading: (size) => <Loader2Icon style={{ width: size, height: size }} className="text-muted-foreground animate-spin shrink-0" />,
}

function ToastItem({
  toast,
  position = 'bottom-right',
  onDismiss,
}: {
  toast: Toast
  position?: ToastPosition
  onDismiss: (id: string) => void
}) {
  const variants = getVariants(position)
  const iconSize = toast.iconSize ?? 16
  const icon = toast.icon ?? (toast.type ? defaultIcons[toast.type](iconSize) : null)

  return (
    <motion.div
      layout
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={cn(
        'flex items-start gap-3 px-4 py-3 rounded-xl shadow-lg',
        'bg-popover border border-border',
        'text-popover-foreground',
        'min-w-[280px] max-w-[380px] w-fit',
        'cursor-default select-none',
      )}
    >
      {icon && <span className="mt-0.5">{icon}</span>}
      <div className="flex flex-col flex-1 gap-0.5">
        <span className="text-sm font-semibold leading-snug">{toast.title}</span>
        {toast.description && (
          <span className="text-xs text-muted-foreground leading-snug">{toast.description}</span>
        )}
      </div>
      {toast.action && (
        <button
          onClick={() => {
            toast.action?.onClick()
            onDismiss(toast.id)
          }}
          className="mt-0.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors shrink-0"
        >
          {toast.action.label}
        </button>
      )}
    </motion.div>
  )
}

export function ToastProvider({
  children,
  defaultPosition = 'bottom-right',
  defaultDuration = 4000,
  max = 3,
}: {
  children: React.ReactNode
  defaultPosition?: ToastPosition
  defaultDuration?: number
  max?: number
}) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const queue = useRef<Toast[]>([])

  const dismiss = useCallback((id?: string) => {
    if (!id) {
      timers.current.forEach(t => clearTimeout(t))
      timers.current.clear()
      queue.current = []
      setToasts([])
      return
    }

    setToasts(prev => {
      const filtered = prev.filter(t => t.id !== id)

      if (queue.current.length > 0 && filtered.length < max) {
        const next = queue.current.shift()!
        const duration = next.type === 'loading' ? Infinity : (next.duration ?? defaultDuration)
        if (duration !== Infinity) {
          const timer = setTimeout(() => dismiss(next.id), duration)
          timers.current.set(next.id, timer)
        }
        return [...filtered, next]
      }

      return filtered
    })

    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [max, defaultDuration])

  const dismissAll = useCallback(() => dismiss(), [dismiss])

  const addToast = useCallback((data: ToastData): string => {
    const id = data.id ?? Math.random().toString(36).slice(2)
    const duration = data.type === 'loading' ? Infinity : (data.duration ?? defaultDuration)
    const newToast: Toast = { ...data, id }

    setToasts(prev => {
      const exists = prev.find(t => t.id === id)
      if (exists) return prev.map(t => t.id === id ? { ...t, ...data, id } : t)

      if (prev.length >= max) {
        queue.current.push(newToast)
        return prev
      }

      return [...prev, newToast]
    })

    if (duration !== Infinity) {
      const old = timers.current.get(id)
      if (old) clearTimeout(old)
      const timer = setTimeout(() => dismiss(id), duration)
      timers.current.set(id, timer)
    }

    return id
  }, [defaultDuration, dismiss, max])

  const update = useCallback((id: string, data: Partial<ToastData>) => {
    setToasts(prev => prev.map(t => {
      if (t.id !== id) return t
      if (data.type !== 'loading') {
        const old = timers.current.get(id)
        if (old) clearTimeout(old)
        const duration = data.duration ?? defaultDuration
        const timer = setTimeout(() => dismiss(id), duration)
        timers.current.set(id, timer)
      }
      return { ...t, ...data }
    }))
  }, [dismiss, defaultDuration])

  const isVisible = useCallback((id: string) =>
    toasts.some(t => t.id === id), [toasts])

  const promise = useCallback(async <T,>(
    p: Promise<T>,
    options: {
      loading: Omit<ToastData, 'type'>
      success: (data: T) => Omit<ToastData, 'type'>
      error: (err: unknown) => Omit<ToastData, 'type'>
    }
  ): Promise<T> => {
    const id = addToast({ ...options.loading, type: 'loading' })
    try {
      const data = await p
      update(id, { ...options.success(data), type: 'success' })
      return data
    } catch (err) {
      update(id, { ...options.error(err), type: 'error' })
      throw err
    }
  }, [addToast, update])

  const toast = useCallback((data: ToastData) => addToast(data), [addToast])
  const success = useCallback((data: Omit<ToastData, 'type'>) => addToast({ ...data, type: 'success' }), [addToast])
  const error = useCallback((data: Omit<ToastData, 'type'>) => addToast({ ...data, type: 'error' }), [addToast])
  const warning = useCallback((data: Omit<ToastData, 'type'>) => addToast({ ...data, type: 'warning' }), [addToast])
  const info = useCallback((data: Omit<ToastData, 'type'>) => addToast({ ...data, type: 'info' }), [addToast])
  const loading = useCallback((data: Omit<ToastData, 'type'>) => addToast({ ...data, type: 'loading' }), [addToast])

  useEffect(() => {
    return () => { timers.current.forEach(t => clearTimeout(t)) }
  }, [])

  const positions = toasts.reduce<Record<string, Toast[]>>((acc, t) => {
    const pos = t.position ?? defaultPosition
    if (!acc[pos]) acc[pos] = []
    acc[pos].push(t)
    return acc
  }, {})

  return (
    <ToastContext.Provider value={{
      toasts, toast, success, error, warning, info, loading,
      dismiss, dismissAll, update, isVisible, promise,
    }}>
      {children}
      {Object.entries(positions).map(([pos, items]) => (
        <div
          key={pos}
          className={cn('fixed z-50 flex flex-col gap-2 pointer-events-none', positionStyles[pos as ToastPosition])}
        >
          <AnimatePresence mode="sync">
            {items.map(t => (
              <div key={t.id} className="pointer-events-auto">
                <ToastItem toast={t} position={pos as ToastPosition} onDismiss={dismiss} />
              </div>
            ))}
          </AnimatePresence>
        </div>
      ))}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}