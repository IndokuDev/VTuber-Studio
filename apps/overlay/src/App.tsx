import { useEffect, useState } from 'react'
import { getSocket } from './lib/socket'
import { useOverlayStore } from './store/useOverlayStore'
import OverlayCanvas from './components/OverlayCanvas'
import { RiCameraOffLine } from 'react-icons/ri'

export default function App() {
  const { setRigConfig, setFaceData, setIsConnected } = useOverlayStore()
  const [permissionState, setPermissionState] = useState<'pending' | 'granted' | 'denied'>('pending')

  // Request camera + mic permission on mount
  useEffect(() => {
    async function requestPermissions() {
      try {
        // Request both camera and mic upfront
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true
        })
        // Stop immediately — AvatarRenderer will re-request with proper deviceId
        stream.getTracks().forEach(t => t.stop())
        setPermissionState('granted')
      } catch (err) {
        console.error('Permission denied:', err)
        setPermissionState('denied')
      }
    }

    requestPermissions()
  }, [])

  // Socket setup
  useEffect(() => {
    if (permissionState !== 'granted') return

    const socket = getSocket()
    socket.on('connect', () => setIsConnected(true))
    socket.on('disconnect', () => setIsConnected(false))
    socket.on('rig:update', (config) => setRigConfig(config))
    socket.on('face:data', (data) => setFaceData(data))

    fetch('/api/rigs')
      .then((r) => r.json())
      .then((rigs) => {
        if (rigs.length > 0) {
          const latest = [...rigs].sort((a: any, b: any) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          )[0]
          setRigConfig(latest)
        }
      })
      .catch(console.error)

    return () => {
      socket.off('connect')
      socket.off('disconnect')
      socket.off('rig:update')
      socket.off('face:data')
    }
  }, [permissionState])

  if (permissionState === 'pending') {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-transparent">
        <div className="flex flex-col items-center gap-3 text-foreground">
          <div className="w-8 h-8 border-2 border-foreground/30 border-t-foreground rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Requesting camera & mic access...</p>
        </div>
      </div>
    )
  }

  if (permissionState === 'denied') {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-transparent">
        <div className="flex flex-col items-center gap-3 text-destructive">
          <RiCameraOffLine className="w-8 h-8" />
          <p className="text-sm">Camera / mic permission denied.</p>
          <p className="text-xs text-muted-foreground">Check browser settings and reload.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-screen h-screen" style={{ background: 'transparent' }}>
      <OverlayCanvas />
    </div>
  )
}