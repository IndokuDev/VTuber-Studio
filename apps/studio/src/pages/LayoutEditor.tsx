import { useState, useRef, useCallback, useEffect } from 'react'
import { useRigStore } from '../store/useRigStore'
import type { LayoutElement, LayoutElementType } from '@vtuber/shared-types'
import { v4 as uuid } from 'uuid'
import { cn } from '@/lib/utils'

const CANVAS_W = 854
const CANVAS_H = 480

const TYPE_COLORS: Record<LayoutElementType, string> = {
  background: 'border-gray-500 bg-gray-500/10',
  avatar:     'border-violet-500 bg-violet-500/10',
  chat:       'border-green-500 bg-green-500/10',
  screen:     'border-orange-500 bg-orange-500/10',
}

const TYPE_LABELS: Record<LayoutElementType, string> = {
  background: '🖼️ Background',
  avatar:     '🎭 Avatar',
  chat:       '💬 Chat',
  screen:     '🖥️ Screen',
}

const ASPECT_RATIOS: Array<{ label: string; value: number | null }> = [
  { label: 'Free',  value: null },
  { label: '16:9',  value: 16 / 9 },
  { label: '4:3',   value: 4 / 3 },
  { label: '1:1',   value: 1 },
  { label: '9:16',  value: 9 / 16 },
]

export default function LayoutEditor() {
  const { activeRig, setActiveRig } = useRigStore()
  const elements: LayoutElement[] = (activeRig?.layout as any)?.elements ?? []
  const canvasRef = useRef<HTMLDivElement>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Drag state
  const dragRef = useRef<{ id: string; startMouseX: number; startMouseY: number; startElX: number; startElY: number } | null>(null)
  // Resize state
  const resizeRef = useRef<{ id: string; startMouseX: number; startMouseY: number; startW: number; startH: number } | null>(null)

  function updateElements(next: LayoutElement[]) {
    if (!activeRig) return
    setActiveRig({ ...activeRig, layout: { ...(activeRig.layout as any), elements: next } })
  }

  function updateElement(id: string, updates: Partial<LayoutElement>) {
    updateElements(elements.map((el) => el.id === id ? { ...el, ...updates } : el))
  }

  function addElement(type: LayoutElementType) {
    const defaults: Record<LayoutElementType, Partial<LayoutElement>> = {
      background: { x: 0,  y: 0,  width: 100, height: 100, aspectRatio: 16/9, zIndex: 0, locked: false },
      screen:     { x: 0,  y: 0,  width: 70,  height: 100, aspectRatio: 16/9, zIndex: 1, locked: false },
      chat:       { x: 72, y: 5,  width: 27,  height: 90,  aspectRatio: null, zIndex: 2, locked: false },
      avatar:     { x: 0,  y: 0,  width: 35,  height: 100, aspectRatio: null, zIndex: 3, locked: false },
    }
    const el: LayoutElement = { id: uuid(), type, ...defaults[type] } as LayoutElement
    updateElements([...elements, el])
    setSelectedId(el.id)
  }

  function removeElement(id: string) {
    updateElements(elements.filter((el) => el.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  // Global mousemove + mouseup untuk drag & resize
  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const scaleX = CANVAS_W / rect.width
      const scaleY = CANVAS_H / rect.height

      if (dragRef.current) {
        const { id, startMouseX, startMouseY, startElX, startElY } = dragRef.current
        const el = elements.find((el) => el.id === id)
        if (!el) return

        const dxPct = ((e.clientX - startMouseX) * scaleX / CANVAS_W) * 100
        const dyPct = ((e.clientY - startMouseY) * scaleY / CANVAS_H) * 100

        const newX = Math.max(0, Math.min(100 - el.width,  startElX + dxPct))
        const newY = Math.max(0, Math.min(100 - el.height, startElY + dyPct))
        updateElement(id, { x: newX, y: newY })
      }

      if (resizeRef.current) {
        const { id, startMouseX, startMouseY, startW, startH } = resizeRef.current
        const el = elements.find((el) => el.id === id)
        if (!el) return

        const dxPct = ((e.clientX - startMouseX) * scaleX / CANVAS_W) * 100
        const dyPct = ((e.clientY - startMouseY) * scaleY / CANVAS_H) * 100

        let newW = Math.max(5, startW + dxPct)
        let newH = Math.max(5, startH + dyPct)

        // Aspect ratio lock — width drives height, account for canvas aspect
        if (el.aspectRatio !== null) {
          const canvasAspect = CANVAS_W / CANVAS_H  // 854/480 ≈ 1.779
          newH = (newW / el.aspectRatio) / canvasAspect * 100
          // re-clamp height in percent
          newH = Math.max(5, newH)
        }

        updateElement(id, { width: newW, height: newH })
      }
    }

    function onMouseUp() {
      dragRef.current = null
      resizeRef.current = null
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [elements])

  function onDragStart(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    const el = elements.find((el) => el.id === id)
    if (!el || el.locked) return
    setSelectedId(id)
    dragRef.current = {
      id,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startElX: el.x,
      startElY: el.y,
    }
  }

  function onResizeStart(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    const el = elements.find((el) => el.id === id)
    if (!el) return
    resizeRef.current = {
      id,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startW: el.width,
      startH: el.height,
    }
  }

  function applyAspectRatio(id: string, ratio: number | null) {
    const el = elements.find((el) => el.id === id)
    if (!el) return

    if (ratio === null) {
      updateElement(id, { aspectRatio: null })
      return
    }

    // Recalculate height based on current width + new ratio
    const canvasAspect = CANVAS_W / CANVAS_H
    const newH = (el.width / ratio) / canvasAspect * 100
    updateElement(id, { aspectRatio: ratio, height: Math.max(5, newH) })
  }

  async function pickBackground(id: string) {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = () => {
        updateElement(id, { backgroundImageBase64: reader.result as string })
      }
      reader.readAsDataURL(file)
    }
    input.click()
  }

  async function pickScreen(id: string) {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true })
      const label = stream.getVideoTracks()[0].label
      stream.getTracks().forEach(t => t.stop())
      updateElement(id, { screenSourceLabel: label })
    } catch {}
  }

  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex)
  const selectedEl = elements.find((el) => el.id === selectedId)

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Toolbar */}
      <div className="border-b border-border px-4 py-2 flex items-center gap-2 shrink-0 flex-wrap">
        <span className="text-xs font-medium text-muted-foreground mr-1">Add:</span>
        {(Object.keys(TYPE_LABELS) as LayoutElementType[]).map((type) => (
          <button
            key={type}
            onClick={() => addElement(type)}
            className="text-xs px-2.5 py-1 rounded border border-border hover:border-primary hover:text-foreground text-muted-foreground transition-colors"
          >
            {TYPE_LABELS[type]}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-muted-foreground">
          Drag to move · Corner handle to resize · Alt+drag = fine control
        </span>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Canvas */}
        <div className="flex-1 flex items-center justify-center bg-muted/5 overflow-hidden p-4">
          <div
            ref={canvasRef}
            className="relative rounded-lg overflow-hidden select-none border border-border"
            style={{
              width: CANVAS_W,
              height: CANVAS_H,
              background: '#111',
              cursor: dragRef.current ? 'grabbing' : 'default',
              maxWidth: '100%',
              aspectRatio: '16/9',
            }}
            onClick={() => setSelectedId(null)}
          >
            {/* Grid */}
            <div className="absolute inset-0 opacity-5 pointer-events-none"
              style={{
                backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
                backgroundSize: `${CANVAS_W / 16}px ${CANVAS_H / 9}px`
              }}
            />

            {/* Rule of thirds */}
            <div className="absolute inset-0 opacity-5 pointer-events-none"
              style={{
                backgroundImage: 'linear-gradient(rgba(255,255,255,.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.8) 1px, transparent 1px)',
                backgroundSize: `${CANVAS_W / 3}px ${CANVAS_H / 3}px`
              }}
            />

            {sorted.map((el) => {
              const isSelected = selectedId === el.id
              return (
                <div
                  key={el.id}
                  className={cn(
                    'absolute border-2 rounded overflow-hidden transition-shadow',
                    TYPE_COLORS[el.type],
                    isSelected && 'ring-1 ring-white/30 shadow-lg'
                  )}
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${el.width}%`,
                    height: `${el.height}%`,
                    zIndex: el.zIndex,
                    cursor: el.locked ? 'not-allowed' : 'grab',
                  }}
                  onMouseDown={(e) => onDragStart(e, el.id)}
                  onClick={(e) => { e.stopPropagation(); setSelectedId(el.id) }}
                >
                  {/* Background preview */}
                  {el.type === 'background' && el.backgroundImageBase64 && (
                    <img
                      src={el.backgroundImageBase64}
                      className="w-full h-full object-cover pointer-events-none"
                      alt="bg"
                    />
                  )}

                  {/* Label */}
                  {!el.backgroundImageBase64 && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-[10px] font-medium text-white/40">{TYPE_LABELS[el.type]}</span>
                    </div>
                  )}

                  <div className="absolute top-1 left-1 text-[9px] font-medium text-white/70 bg-black/50 rounded px-1 pointer-events-none">
                    {TYPE_LABELS[el.type]} {el.locked ? '🔒' : ''}
                  </div>

                  {/* Resize handle */}
                  {isSelected && !el.locked && (
                    <div
                      className="absolute bottom-0 right-0 w-5 h-5 bg-white/80 hover:bg-white cursor-se-resize rounded-tl"
                      style={{ zIndex: 999 }}
                      onMouseDown={(e) => { e.stopPropagation(); onResizeStart(e, el.id) }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Right panel */}
        <aside className="w-64 border-l border-border overflow-y-auto shrink-0 p-4 flex flex-col gap-4">
          {/* Element list */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Layers</span>
            {[...elements].sort((a, b) => b.zIndex - a.zIndex).map((el) => (
              <div
                key={el.id}
                onClick={() => setSelectedId(el.id)}
                className={cn(
                  'flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer text-xs transition-colors',
                  selectedId === el.id ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <span>{TYPE_LABELS[el.type]}</span>
                <span className="ml-auto text-[9px] opacity-50">z:{el.zIndex}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); removeElement(el.id) }}
                  className="hover:text-destructive opacity-50 hover:opacity-100"
                >✕</button>
              </div>
            ))}
          </div>

          {/* Selected element properties */}
          {selectedEl && (
            <>
              <div className="border-t border-border pt-3 flex flex-col gap-3">
                <span className="text-xs font-medium">{TYPE_LABELS[selectedEl.type]}</span>

                {/* Position & Size */}
                <div className="grid grid-cols-2 gap-2">
                  {(['x', 'y', 'width', 'height'] as const).map((prop) => (
                    <div key={prop} className="flex flex-col gap-1">
                      <label className="text-[10px] text-muted-foreground uppercase">{prop}</label>
                      <input
                        type="number"
                        value={Math.round(selectedEl[prop])}
                        onChange={(e) => {
                          const val = Number(e.target.value)
                          if (prop === 'width' && selectedEl.aspectRatio !== null) {
                            const canvasAspect = CANVAS_W / CANVAS_H
                            const newH = (val / selectedEl.aspectRatio) / canvasAspect * 100
                            updateElement(selectedEl.id, { width: val, height: Math.max(5, newH) })
                          } else {
                            updateElement(selectedEl.id, { [prop]: val })
                          }
                        }}
                        className="text-xs bg-muted/20 border border-border rounded px-2 py-1 w-full"
                      />
                    </div>
                  ))}
                </div>

                {/* Aspect ratio */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-muted-foreground uppercase">Aspect Ratio</label>
                  <div className="flex flex-wrap gap-1">
                    {ASPECT_RATIOS.map(({ label, value }) => (
                      <button
                        key={label}
                        onClick={() => applyAspectRatio(selectedEl.id, value)}
                        className={cn(
                          'text-[10px] px-2 py-0.5 rounded border transition-colors',
                          selectedEl.aspectRatio === value
                            ? 'border-primary text-primary bg-primary/10'
                            : 'border-border text-muted-foreground hover:border-primary/50'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Z-index */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-muted-foreground uppercase">Layer Order</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => updateElement(selectedEl.id, { zIndex: Math.max(0, selectedEl.zIndex - 1) })}
                      className="flex-1 text-xs border border-border rounded py-1 hover:border-primary/50"
                    >↓ Back</button>
                    <button
                      onClick={() => updateElement(selectedEl.id, { zIndex: selectedEl.zIndex + 1 })}
                      className="flex-1 text-xs border border-border rounded py-1 hover:border-primary/50"
                    >↑ Front</button>
                  </div>
                </div>

                {/* Lock */}
                <button
                  onClick={() => updateElement(selectedEl.id, { locked: !selectedEl.locked })}
                  className={cn(
                    'text-xs px-3 py-1.5 rounded border w-full transition-colors',
                    selectedEl.locked
                      ? 'border-yellow-500/50 text-yellow-400 bg-yellow-500/10'
                      : 'border-border text-muted-foreground hover:border-primary/50'
                  )}
                >
                  {selectedEl.locked ? '🔒 Locked' : '🔓 Lock Position'}
                </button>

                {/* Background image picker */}
                {selectedEl.type === 'background' && (
                  <button
                    onClick={() => pickBackground(selectedEl.id)}
                    className="text-xs border border-border rounded px-2 py-1.5 hover:border-primary/50 transition-colors text-left truncate"
                  >
                    {selectedEl.backgroundImageBase64 ? '✓ Change Background Image' : '+ Upload Background Image'}
                  </button>
                )}

                {/* Screen source picker */}
                {selectedEl.type === 'screen' && (
                  <button
                    onClick={() => pickScreen(selectedEl.id)}
                    className="text-xs border border-border rounded px-2 py-1.5 hover:border-primary/50 transition-colors text-left truncate"
                  >
                    {selectedEl.screenSourceLabel ? `✓ ${selectedEl.screenSourceLabel}` : 'Click to pick window/screen'}
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}