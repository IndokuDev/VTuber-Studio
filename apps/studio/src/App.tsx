import { useEffect, useRef } from 'react'
import { useRigStore } from './store/useRigStore'
import { enumerateDevices } from './lib/devices'
import { getSocket } from './lib/socket'
import Dashboard from './pages/Dashboard'
import RigEditor from './pages/RigEditor'
import { ThemeProvider } from '@/components/ui/theme-provider'
import { ToastProvider, useToast } from '@/components/ui/toast'

function AppInner() {
  const { setCameras, setMics, activeRig } = useRigStore()
  const { toast } = useToast()
  const permissionAsked = useRef(false)

  useEffect(() => {
    getSocket()

    // Check existing permission first — jangan request langsung
    async function checkPermissions() {
      try {
        const camPerm = await navigator.permissions.query({ name: 'camera' as PermissionName })
        const micPerm = await navigator.permissions.query({ name: 'microphone' as PermissionName })

        if (camPerm.state === 'granted' && micPerm.state === 'granted') {
          // Already granted — silently enumerate
          const { cameras, mics } = await enumerateDevices()
          setCameras(cameras)
          setMics(mics)
          return
        }

        if (camPerm.state === 'denied' || micPerm.state === 'denied') {
          // Denied — just enumerate without requesting
          const { cameras, mics } = await enumerateDevices()
          setCameras(cameras)
          setMics(mics)
          return
        }

        // Prompt state — show toast with button to request
        if (!permissionAsked.current) {
          permissionAsked.current = true
          toast({
            type: 'info',
            title: 'Camera & Mic Access',
            description: 'Grant access to use face tracking and audio.',
            duration: 0, // stay until dismissed
            action: {
              label: 'Allow',
              onClick: async () => {
                try {
                  const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
                  stream.getTracks().forEach(t => t.stop())
                  const { cameras, mics } = await enumerateDevices()
                  setCameras(cameras)
                  setMics(mics)
                  toast({ type: 'success', title: 'Access granted', duration: 2000 })
                } catch {
                  toast({ type: 'error', title: 'Access denied', description: 'Check browser settings.', duration: 4000 })
                }
              }
            }
          })
        }
      } catch {
        // permissions API not supported — just try enumerate silently
        try {
          const { cameras, mics } = await enumerateDevices()
          setCameras(cameras)
          setMics(mics)
        } catch { }
      }
    }

    checkPermissions()
  }, [])

  return (
    <div className="w-screen h-screen overflow-hidden bg-background text-foreground">
      {activeRig ? <RigEditor /> : <Dashboard />}
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider defaultTheme="dark">
      <ToastProvider defaultPosition="bottom-right">
        <AppInner />
      </ToastProvider>
    </ThemeProvider>
  )
}