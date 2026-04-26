import { useEffect } from 'react'
import { useRigStore } from '@/store/useRigStore'
import { Button } from '@/components/ui/button'
import { ColorModeButton } from '@/components/ui'
import { Calendar, PlusIcon, UserIcon } from 'lucide-react'

export default function Dashboard() {
  const { rigs, setRigs, setActiveRig } = useRigStore()

  useEffect(() => {
    fetch('/api/rigs')
      .then((r) => r.json())
      .then(setRigs)
      .catch(console.error)
  }, [])

  async function createNewRig() {
    const res = await fetch('/api/rigs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'New Rig',
        parts: [],
        layout: {
          templateId: 'default',
          avatarRegion: { x: 0, y: 0, width: 100, height: 100 },
          chatRegion: null,
          backgroundColor: 'transparent',
          elements: []
        }
      })
    })
    const rig = await res.json()
    setRigs([...rigs, rig])
    setActiveRig(rig)
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-3xl font-bold tracking-tight">VTuber Studio</h1>
        <p className="text-sm text-muted-foreground">Select or create a rig to get started</p>
      </div>

      <div className="flex flex-col gap-2 w-80">
        {rigs.length === 0 && (
          <p className="text-sm text-center text-muted-foreground py-4">
            No rigs yet.
          </p>
        )}

        {rigs.map((rig) => (
          <Button
            key={rig.id}
            variant="outline"
            className="w-full h-auto py-3 flex flex-col items-start gap-0.5"
            onClick={() => setActiveRig(rig)}
          >
            <span className="font-medium">{rig.name}</span>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <UserIcon className="w-3 h-3" />
              {rig.parts.length} parts
              <span className="mx-1">·</span>
              <Calendar className="w-3 h-3" />
              {new Date(rig.updatedAt).toLocaleDateString()}
            </span>
          </Button>
        ))}

        <Button onClick={createNewRig} className="w-full">
          <PlusIcon className="w-4 h-4 mr-1" />
          New Rig
        </Button>
      </div>

      <ColorModeButton />
    </div>
  )
}