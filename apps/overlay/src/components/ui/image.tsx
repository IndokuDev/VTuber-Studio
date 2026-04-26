import { useState, useRef, useEffect, forwardRef } from 'react'
import { cn } from '@/lib/utils'

type ObjectFit = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'
type ObjectPosition = 'center' | 'top' | 'bottom' | 'left' | 'right' | string

export interface ImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string
  alt: string
  width?: number
  height?: number
  fill?: boolean
  priority?: boolean
  placeholder?: 'blur' | 'empty' | 'skeleton'
  blurDataURL?: string
  objectFit?: ObjectFit
  objectPosition?: ObjectPosition
  fallback?: string
  className?: string
  containerClassName?: string
  onLoadComplete?: () => void
  onError?: (e: React.SyntheticEvent<HTMLImageElement>) => void
}

const Image = forwardRef<HTMLImageElement, ImageProps>(({
  src,
  alt,
  width,
  height,
  fill = false,
  priority = false,
  placeholder = 'empty',
  blurDataURL,
  objectFit = 'cover',
  objectPosition = 'center',
  fallback,
  className,
  containerClassName,
  onLoadComplete,
  onError,
  ...props
}, ref) => {
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [inView, setInView] = useState(priority)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (priority) return
    const el = containerRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [priority])

  const handleLoad = () => {
    setLoaded(true)
    onLoadComplete?.()
  }

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setError(true)
    onError?.(e)
  }

  const imgStyle: React.CSSProperties = {
    objectFit,
    objectPosition,
    ...(fill ? {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
    } : {}),
  }

  const showBlur = placeholder === 'blur' && !loaded && blurDataURL
  const showSkeleton = placeholder === 'skeleton' && !loaded
  const imgSrc = error ? (fallback ?? src) : src

  return (
    <div
      ref={containerRef}
      className={cn(
        'overflow-hidden',
        fill ? 'relative' : 'inline-block',
        containerClassName
      )}
      style={fill ? undefined : { width, height }}
    >
      {/* Skeleton placeholder */}
      {showSkeleton && (
        <div
          className={cn(
            'absolute inset-0 animate-pulse bg-zinc-200 dark:bg-zinc-700',
            loaded && 'hidden'
          )}
        />
      )}

      {/* Blur placeholder */}
      {showBlur && (
        <img
          src={blurDataURL}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full scale-110 blur-lg transition-opacity duration-300"
          style={{ opacity: loaded ? 0 : 1, objectFit, objectPosition }}
        />
      )}

      {/* Main image */}
      {inView && (
        <img
          ref={ref}
          src={imgSrc}
          alt={alt}
          width={!fill ? width : undefined}
          height={!fill ? height : undefined}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          onLoad={handleLoad}
          onError={handleError}
          className={cn(
            'transition-opacity duration-300',
            loaded ? 'opacity-100' : 'opacity-0',
            className
          )}
          style={imgStyle}
          {...props}
        />
      )}

      {/* Empty placeholder sebelum inView */}
      {!inView && (
        <div
          className="bg-zinc-100 dark:bg-zinc-800"
          style={{ width, height }}
        />
      )}
    </div>
  )
})

Image.displayName = 'Image'

export default Image