import { useEffect, useRef, useState } from 'react'
import { Button } from "@/components/ui"

export default function ScreenElement({ sourceLabel }: { sourceLabel?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function startCapture() {
    try {
      setError(null)

      // Stop stream lama kalau ada
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop())
      }

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 60 },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      })

      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream

        // Penting: explicitly play
        try {
          await videoRef.current.play()
        } catch (playErr) {
          console.warn('autoplay blocked, retrying...', playErr)
          videoRef.current.muted = true
          await videoRef.current.play()
        }

        setCapturing(true)
      }

      // Handle user stop sharing dari browser UI
      stream.getVideoTracks()[0].onended = () => {
        setCapturing(false)
        streamRef.current = null
        if (videoRef.current) {
          videoRef.current.srcObject = null
        }
      }

    } catch (err: any) {
      if (err.name !== 'NotAllowedError') {
        setError(err.message)
      }
      setCapturing(false)
    }
  }

  // Cleanup pas unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop())
    }
  }, [])

  return (
    <div className="relative w-full h-full">
      {/* Video selalu ada di DOM, cuma hidden kalau belum capturing */}
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay
        className="w-full h-full object-contain bg-black"
        style={{ display: capturing ? 'block' : 'none' , borderRadius: '4px' }}
      />

      {/* Overlay prompt kalau belum capturing */}
      {!capturing && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center cursor-pointer group"
          style={{ background: 'rgba(0,0,0,0.4)', borderRadius: '4px' }}
          onClick={startCapture}
        >
          <span className="text-4xl mb-2">🖥️</span>
          <span className="text-white/70 text-sm font-medium group-hover:text-white transition-colors">
            Click to share screen/window
          </span>
          {sourceLabel && (
            <span className="text-white/40 text-xs mt-1 truncate max-w-[80%] text-center">
              Last: {sourceLabel}
            </span>
          )}
          {error && (
            <span className="text-red-400 text-xs mt-2">{error}</span>
          )}
        </div>
      )}

      {/* Stop button saat capturing */}
      {capturing && (
        <Button
          onClick={() => {
            streamRef.current?.getTracks().forEach(t => t.stop())
            setCapturing(false)
            streamRef.current = null
            if (videoRef.current) videoRef.current.srcObject = null
          }}
          className="absolute top-2 right-2 text-[10px] bg-black/50 text-white/60 hover:text-white px-2 py-1 rounded transition-colors"
          style={{ zIndex: 10 }}
        >
          ⏹ Stop
        </Button>
      )}
    </div>
  )
}