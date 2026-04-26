import { useState } from 'react'
import PartsList from '../components/editor/PartsList'
import CanvasPreview from '../components/editor/CanvasPreview'
import PartProperties from '../components/editor/PartProperties'
import EditorHeader from '../components/editor/EditorHeader'
import CameraPanel from '../components/editor/CameraPanel'
import LayoutEditor from './LayoutEditor'
import UVMapper from '../components/editor/UVMapper'
import MeshEditor from '../components/editor/MeshEditor'
import { cn } from '@/lib/utils'
import { RiLayoutLine, RiImageLine, RiScissorsCutLine } from 'react-icons/ri'
import { PiBone } from 'react-icons/pi'

type Tab = 'uv' | 'mesh' | 'rig' | 'layout'

export default function RigEditor() {
  const [tab, setTab] = useState<Tab>('uv')

  const tabs = [
    { id: 'uv' as Tab, label: 'UV Atlas', icon: RiImageLine },
    { id: 'mesh' as Tab, label: 'Mesh & Bones', icon: PiBone },
    { id: 'rig' as Tab, label: 'Rig & Animate', icon: RiScissorsCutLine },
    { id: 'layout' as Tab, label: 'Overlay Layout', icon: RiLayoutLine },
  ]

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden">
      <EditorHeader />

      <div className="flex border-b border-border shrink-0 px-4 bg-background">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              'flex items-center gap-1.5 text-xs px-4 py-2.5 border-b-2 transition-colors',
              tab === id
                ? 'border-primary text-foreground font-medium'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* UV Atlas Tab */}
      {tab === 'uv' && (
        <div className="flex-1 overflow-hidden">
          <UVMapper />
        </div>
      )}

      {/* Mesh & Bones Tab */}
      {tab === 'mesh' && (
        <div className="flex flex-1 overflow-hidden">
          <aside className="w-52 border-r border-border flex flex-col overflow-hidden shrink-0 bg-background">
            <PartsList />
          </aside>
          <main className="flex-1 overflow-hidden">
            <MeshEditor />
          </main>
        </div>
      )}

      {/* Rig & Animate Tab */}
      {tab === 'rig' && (
        <div className="flex flex-1 overflow-hidden">
          <aside className="w-52 border-r border-border flex flex-col overflow-hidden shrink-0 bg-background">
            <PartsList />
            <CameraPanel />
          </aside>
          <main className="flex-1 flex items-center justify-center overflow-hidden bg-muted/20">
            <CanvasPreview />
          </main>
          <aside className="w-72 border-l border-border overflow-y-auto shrink-0 bg-background">
            <PartProperties />
          </aside>
        </div>
      )}

      {/* Overlay Layout Tab */}
      {tab === 'layout' && (
        <div className="flex-1 overflow-hidden bg-background">
          <LayoutEditor />
        </div>
      )}
    </div>
  )
}