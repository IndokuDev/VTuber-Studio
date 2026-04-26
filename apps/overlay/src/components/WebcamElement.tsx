import { useEffect, useRef } from 'react'

export default function WebcamElement({ deviceId }: { deviceId?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!deviceId) return
    let stream: MediaStream

    navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: deviceId } }
    }).then((s) => {
      stream = s
      if (videoRef.current) {
        videoRef.current.srcObject = s
        videoRef.current.play()
      }
    }).catch(console.error)

    return () => stream?.getTracks().forEach((t) => t.stop())
  }, [deviceId])

  if (!deviceId) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black/30 rounded-lg border border-white/10">
        <span className="text-white/40 text-xs">No webcam selected</span>
      </div>
    )
  }

  return (
    <video
      ref={videoRef}
      muted
      playsInline
      className="w-full h-full object-cover rounded-lg"
      style={{ transform: 'scaleX(-1)' }} // mirror
    />
  )
}