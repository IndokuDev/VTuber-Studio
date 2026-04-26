import { useState, useRef, useEffect } from 'react'
import { useRigStore } from '@/store/useRigStore'
import { emitRigUpdate } from '@/lib/socket'
import { applyPresetsToAllParts } from '@/lib/presets'
import {
  RiSaveLine, RiExternalLinkLine,
  RiArrowGoBackLine, RiArrowGoForwardLine
} from 'react-icons/ri'
import { useToast } from '@/components/ui/toast'
import { getSocket } from '@/lib/socket'
import { ColorModeButton, Button } from '@/components/ui'
import { Check } from 'lucide-react'
import { PiMagicWand } from 'react-icons/pi'

export default function EditorHeader() {
  const { activeRig, setActiveRig, updateRigName, setIsTracking, undo, redo, history, historyIndex } = useRigStore()
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(activeRig?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  useEffect(() => {
    setNameVal(activeRig?.name ?? '')
  }, [activeRig?.id])

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  function commitName() {
    const trimmed = nameVal.trim()
    if (!trimmed || !activeRig) { setEditing(false); return }
    updateRigName(trimmed)
    setEditing(false)
  }

  function applyAllPresets() {
    if (!activeRig) return
    setActiveRig({ ...activeRig, parts: applyPresetsToAllParts(activeRig.parts as any) as any })
  }

  async function saveRig() {
    if (!activeRig) return
    setSaving(true)
    try {
      const res = await fetch(`/api/rigs/${activeRig.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeRig)
      })
      const updated = await res.json()
      setActiveRig(updated)
      emitRigUpdate(updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch {
      toast({ type: 'error', title: 'Save failed', duration: 3000 })
    }
    setSaving(false)
  }

  function launchOverlay() {
    window.open('http://localhost:5174', 'vtuber-overlay', 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no')
    const socket = getSocket()
    socket.once('overlay:ready', () => setIsTracking(true))
  }

  const canUndo = historyIndex > 0
  const canRedo = historyIndex < history.length - 1

  return (
    <header className="h-12 border-b border-border flex items-center px-4 gap-2 shrink-0 bg-background">
      <span className="font-semibold text-sm tracking-tight">VTuber Studio</span>
      <span className="text-border select-none">·</span>

      {editing ? (
        <input
          ref={inputRef}
          value={nameVal}
          onChange={(e) => setNameVal(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitName()
            if (e.key === 'Escape') { setNameVal(activeRig?.name ?? ''); setEditing(false) }
          }}
          className="text-sm bg-transparent border-b border-primary outline-none w-40"
        />
      ) : (
        <button
          onClick={() => setEditing(true)}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors group flex items-center gap-1"
          title="Click to rename"
        >
          {activeRig?.name ?? 'Untitled'}
          <span className="opacity-0 group-hover:opacity-60 text-[10px] transition-opacity ml-1">✎</span>
        </button>
      )}

      {/* Undo/Redo */}
      <div className="flex items-center gap-0.5 ml-1">
        <Button
          variant="ghost" size="icon" className="h-7 w-7"
          onClick={undo} disabled={!canUndo}
          title="Undo (Ctrl+Z)"
        >
          <RiArrowGoBackLine className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="ghost" size="icon" className="h-7 w-7"
          onClick={redo} disabled={!canRedo}
          title="Redo (Ctrl+Y)"
        >
          <RiArrowGoForwardLine className="w-3.5 h-3.5" />
        </Button>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <ColorModeButton />

        <Button variant="outline" size="sm" onClick={applyAllPresets}>
          <PiMagicWand className="w-3.5 h-3.5 mr-1" />
          Auto Preset
        </Button>

        <Button variant="outline" size="sm" onClick={saveRig} disabled={saving}>
          {saved
            ? <><Check className="w-3.5 h-3.5 mr-1" />Saved</>
            : <><RiSaveLine className="w-3.5 h-3.5 mr-1" />{saving ? 'Saving...' : 'Save'}</>
          }
        </Button>

        <Button size="sm" onClick={launchOverlay}>
          <RiExternalLinkLine className="w-3.5 h-3.5 mr-1" />
          Launch Overlay
        </Button>
      </div>
    </header>
  )
}