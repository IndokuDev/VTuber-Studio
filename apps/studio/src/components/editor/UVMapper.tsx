import { useRef, useState, useCallback, useEffect } from 'react'
import { v4 as uuid } from 'uuid'
import type { MeshPart, UVRegion } from '@vtuber/shared-types'
import { useRigStore } from '@/store/useRigStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { autoSplitAtlas, generateOutlineMesh } from '@/lib/autoSplit'
import {
  RiAddLine, RiCheckLine, RiScissorsLine,
  RiLoader4Line, RiZoomInLine, RiZoomOutLine,
  RiDeleteBinLine
} from 'react-icons/ri'

const SERVER = 'http://localhost:3001'

function resolveUrl(url: string): string {
  if (!url) return ''
  if (url.startsWith('data:')) return url
  if (url.startsWith('http')) return url
  return `${SERVER}${url}`
}

type DraftRegion = { startX: number; startY: number; endX: number; endY: number }

export default function UVMapper() {
  const { activeRig, setTextureAtlas, addPart, removePart, undo, redo } = useRigStore()
  const { toast } = useToast()
  const imgRef = useRef<HTMLImageElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const [imgSize, setImgSize] = useState({ w: 1, h: 1 })
  const [imgLoaded, setImgLoaded] = useState(false)
  const [draft, setDraft] = useState<DraftRegion | null>(null)
  const [dragging, setDragging] = useState(false)
  const [pendingRegion, setPendingRegion] = useState<UVRegion | null>(null)
  const [partLabel, setPartLabel] = useState('')
  const [zoom, setZoom] = useState(0.5)
  const [splitting, setSplitting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null)

  const atlasUrl = activeRig?.textureAtlasUrl
  const resolvedUrl = resolveUrl(atlasUrl ?? '')

  // Load image size when atlasUrl changes
  useEffect(() => {
    if (!atlasUrl) { setImgLoaded(false); return }
    setImgLoaded(false)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight })
      setImgLoaded(true)
    }
    img.onerror = () => setImgLoaded(false)
    img.src = resolveUrl(atlasUrl)
  }, [atlasUrl])

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo() }
      if (e.key === 'Escape') { setPendingRegion(null); setDraft(null); setSelectedPartId(null) }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPartId) {
        removePart(selectedPartId)
        setSelectedPartId(null)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [undo, redo, selectedPartId, removePart])

  async function handleAtlasUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !activeRig) return
    e.target.value = ''

    setUploading(true)
    const id = toast({ type: 'loading', title: 'Uploading texture...', description: file.name })

    try {
      const form = new FormData()
      form.append('texture', file, file.name)

      const res = await fetch(`/api/rigs/${activeRig.id}/texture`, {
        method: 'POST',
        body: form
      })

      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()

      setTextureAtlas(data.textureUrl) // stores "/textures/xxx.png"
      toast({ id, type: 'success', title: 'Texture uploaded', duration: 2000 })
    } catch (err) {
      toast({ id, type: 'error', title: 'Upload failed', description: String(err), duration: 4000 })
    }

    setUploading(false)
  }

  async function handleAutoSplit() {
    if (!atlasUrl || !imgLoaded || imgSize.w <= 1) return
    setSplitting(true)

    const id = toast({
      type: 'loading',
      title: 'Detecting sprites...',
      description: `Analyzing ${imgSize.w}×${imgSize.h}px atlas`
    })

    try {
      const regions = await autoSplitAtlas(resolvedUrl, 10, 2)

      if (regions.length === 0) {
        toast({
          id,
          type: 'warning',
          title: 'No sprites detected',
          description: 'Make sure PNG has transparent background (RGBA)',
          duration: 5000
        })
        setSplitting(false)
        return
      }

      let added = 0
      for (const region of regions) {
        const { vertices, triangles } = await generateOutlineMesh(
          resolvedUrl, region, imgSize.w, imgSize.h
        )
        const part: MeshPart = {
          id: uuid(),
          label: region.suggestedLabel,
          uvRegion: region,
          vertices,
          triangles,
          bones: [],
          weights: [],
          offsetX: 0,
          offsetY: 0,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          zIndex: (activeRig?.parts.length ?? 0) + added,
          parentId: null,
          visible: true,
          boneMappings: [],
        }
        addPart(part)
        added++
      }

      toast({
        id,
        type: 'success',
        title: `Found ${regions.length} sprites`,
        description: 'Auto-mesh applied. Go to Mesh & Bones to refine.',
        duration: 4000
      })
    } catch (err) {
      toast({ id, type: 'error', title: 'Auto-split failed', description: String(err), duration: 4000 })
    }

    setSplitting(false)
  }

  // Convert mouse event → image pixel coordinates
  function eventToImgCoords(e: React.MouseEvent): { x: number; y: number } {
    const rect = imgRef.current!.getBoundingClientRect()
    const scaleX = imgSize.w / rect.width
    const scaleY = imgSize.h / rect.height
    return {
      x: Math.max(0, Math.min(imgSize.w, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(imgSize.h, (e.clientY - rect.top) * scaleY)),
    }
  }

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (!atlasUrl || !imgLoaded || e.button !== 0) return
    e.preventDefault()
    setPendingRegion(null)
    setSelectedPartId(null)
    const { x, y } = eventToImgCoords(e)
    setDraft({ startX: x, startY: y, endX: x, endY: y })
    setDragging(true)
  }, [atlasUrl, imgLoaded, imgSize])

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging || !draft) return
    const { x, y } = eventToImgCoords(e)
    setDraft((d) => d ? { ...d, endX: x, endY: y } : null)
  }, [dragging, draft, imgSize])

  const onMouseUp = useCallback(() => {
    if (!draft) return
    setDragging(false)
    const x = Math.min(draft.startX, draft.endX)
    const y = Math.min(draft.startY, draft.endY)
    const w = Math.abs(draft.endX - draft.startX)
    const h = Math.abs(draft.endY - draft.startY)
    if (w < 5 || h < 5) { setDraft(null); return }
    setPendingRegion({ x, y, width: w, height: h })
    setPartLabel('')
  }, [draft])

  async function confirmPart() {
    if (!pendingRegion || !activeRig || !atlasUrl) return
    const label = partLabel.trim() || `part_${activeRig.parts.length + 1}`

    const { vertices, triangles } = await generateOutlineMesh(
      resolvedUrl, pendingRegion, imgSize.w, imgSize.h
    )

    const part: MeshPart = {
      id: uuid(),
      label,
      uvRegion: pendingRegion,
      vertices,
      triangles,
      bones: [],
      weights: [],
      offsetX: 0,
      offsetY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      zIndex: activeRig.parts.length,
      parentId: null,
      visible: true,
      boneMappings: [],
    }

    addPart(part)
    toast({ type: 'success', title: `Part "${label}" created`, duration: 2000 })
    setPendingRegion(null)
    setDraft(null)
    setPartLabel('')
  }

  // Convert image pixel coords → display coords (accounting for zoom)
  function toDisplay(px: number, py: number, pw: number, ph: number) {
    // Use imgSize as reference — zoom applied via CSS width/height
    return {
      left: (px / imgSize.w) * (imgSize.w * zoom),
      top: (py / imgSize.h) * (imgSize.h * zoom),
      width: (pw / imgSize.w) * (imgSize.w * zoom),
      height: (ph / imgSize.h) * (imgSize.h * zoom),
    }
  }

  const draftDisplay = draft && imgLoaded ? (() => {
    const x = Math.min(draft.startX, draft.endX)
    const y = Math.min(draft.startY, draft.endY)
    const w = Math.abs(draft.endX - draft.startX)
    const h = Math.abs(draft.endY - draft.startY)
    return toDisplay(x, y, w, h)
  })() : null

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Toolbar */}
      <div className="border-b border-border px-4 py-2 flex items-center gap-2 shrink-0 flex-wrap">
        <Button
          size="sm"
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          {uploading
            ? <RiLoader4Line className="w-3.5 h-3.5 mr-1 animate-spin" />
            : <RiAddLine className="w-3.5 h-3.5 mr-1" />
          }
          {atlasUrl ? 'Replace Atlas' : 'Import Texture Atlas'}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png"
          className="hidden"
          onChange={handleAtlasUpload}
        />

        {atlasUrl && imgLoaded && (
          <>
            <Button
              size="sm"
              variant="default"
              onClick={handleAutoSplit}
              disabled={splitting || !imgLoaded}
            >
              {splitting
                ? <RiLoader4Line className="w-3.5 h-3.5 mr-1 animate-spin" />
                : <RiScissorsLine className="w-3.5 h-3.5 mr-1" />
              }
              Auto Split
            </Button>

            <span className="text-xs text-muted-foreground">
              {imgSize.w > 1 ? `${imgSize.w}×${imgSize.h}px` : 'Loading...'} — drag to define regions manually
            </span>
          </>
        )}

        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-muted-foreground mr-1">Zoom</span>
          <Button
            size="sm" variant="outline" className="h-7 w-7 p-0"
            onClick={() => setZoom((z) => Math.max(0.1, +(z - 0.25).toFixed(2)))}
          >
            <RiZoomOutLine className="w-3.5 h-3.5" />
          </Button>
          <span className="text-xs w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button
            size="sm" variant="outline" className="h-7 w-7 p-0"
            onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
          >
            <RiZoomInLine className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Atlas canvas area */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto bg-muted/10 p-4"
          style={{ backgroundImage: 'repeating-conic-gradient(hsl(var(--muted)) 0% 25%, transparent 0% 50%)', backgroundSize: '16px 16px' }}
        >
          {!atlasUrl ? (
            <div
              className="border-2 border-dashed border-border rounded-lg flex items-center justify-center h-full cursor-pointer hover:border-primary/50 transition-colors min-h-64 bg-background/50"
              onClick={() => fileRef.current?.click()}
            >
              <div className="text-center space-y-2">
                <RiAddLine className="w-10 h-10 mx-auto text-muted-foreground" />
                <p className="text-sm text-muted-foreground font-medium">Import Texture Atlas PNG</p>
                <p className="text-xs text-muted-foreground">Single PNG with all character parts (RGBA transparent background)</p>
              </div>
            </div>
          ) : !imgLoaded ? (
            <div className="flex items-center justify-center h-full gap-2">
              <RiLoader4Line className="w-5 h-5 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Loading texture...</span>
            </div>
          ) : (
            <div
              className="relative inline-block select-none"
              style={{ cursor: dragging ? 'crosshair' : 'default' }}
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
            >
              {/* Texture image */}
              <img
                ref={imgRef}
                src={resolvedUrl}
                alt="texture atlas"
                crossOrigin="anonymous"
                draggable={false}
                style={{
                  display: 'block',
                  width: imgSize.w * zoom,
                  height: imgSize.h * zoom,
                  imageRendering: zoom > 1 ? 'pixelated' : 'auto',
                  userSelect: 'none',
                }}
              />

              {/* Existing part overlays */}
              {activeRig?.parts.map((part) => {
                const d = toDisplay(part.uvRegion.x, part.uvRegion.y, part.uvRegion.width, part.uvRegion.height)
                const isSelected = selectedPartId === part.id
                return (
                  <div
                    key={part.id}
                    className={`absolute pointer-events-auto cursor-pointer transition-colors ${isSelected
                      ? 'border-2 border-primary bg-primary/20'
                      : 'border border-primary/50 bg-primary/5 hover:bg-primary/15'
                      }`}
                    style={{ left: d.left, top: d.top, width: d.width, height: d.height }}
                    onClick={(e) => { e.stopPropagation(); setSelectedPartId(isSelected ? null : part.id) }}
                  >
                    <span className="absolute top-0.5 left-0.5 text-[9px] bg-primary text-primary-foreground px-1 rounded leading-none pointer-events-none whitespace-nowrap">
                      {part.label}
                    </span>
                    {isSelected && (
                      <button
                        className="absolute top-0.5 right-0.5 bg-destructive text-destructive-foreground rounded p-0.5 hover:opacity-80"
                        onClick={(e) => { e.stopPropagation(); removePart(part.id); setSelectedPartId(null) }}
                        title="Delete part"
                      >
                        <RiDeleteBinLine className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                )
              })}

              {/* Draft rectangle */}
              {draftDisplay && (
                <div
                  className="absolute border-2 border-yellow-400 bg-yellow-400/15 pointer-events-none"
                  style={draftDisplay}
                />
              )}

              {/* Confirm popup */}
              {pendingRegion && (() => {
                const d = toDisplay(pendingRegion.x, pendingRegion.y, pendingRegion.width, pendingRegion.height)
                const popupTop = d.top + d.height + 8
                const popupLeft = Math.min(d.left, (imgSize.w * zoom) - 200)
                return (
                  <div
                    className="absolute z-30 bg-card border border-border rounded-lg shadow-xl p-2 flex gap-2 items-center"
                    style={{ left: popupLeft, top: popupTop }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Input
                      autoFocus
                      value={partLabel}
                      onChange={(e) => setPartLabel(e.target.value)}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Enter') confirmPart()
                        if (e.key === 'Escape') { setPendingRegion(null); setDraft(null) }
                      }}
                      placeholder="Part name..."
                      className="h-7 text-xs w-36"
                    />
                    <Button size="sm" className="h-7 px-2 shrink-0" onClick={confirmPart}>
                      <RiCheckLine className="w-3.5 h-3.5" />
                    </Button>
                    <button
                      className="text-muted-foreground hover:text-foreground text-xs px-1"
                      onClick={() => { setPendingRegion(null); setDraft(null) }}
                    >
                      ✕
                    </button>
                  </div>
                )
              })()}
            </div>
          )}
        </div>

        {/* Parts sidebar */}
        <div className="w-56 border-l border-border overflow-y-auto bg-background flex flex-col shrink-0">
          <div className="px-3 py-2 border-b border-border flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Parts ({activeRig?.parts.length ?? 0})
            </span>
            {(activeRig?.parts.length ?? 0) > 0 && (
              <span className="text-[10px] text-muted-foreground">click to select</span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-1">
            {(activeRig?.parts.length ?? 0) === 0 && (
              <p className="text-xs text-muted-foreground text-center mt-6 px-3 leading-relaxed">
                No parts yet.<br />
                Use Auto Split or drag to define regions.
              </p>
            )}

            {activeRig?.parts.map((part) => {
              const isSelected = selectedPartId === part.id
              return (
                <div
                  key={part.id}
                  onClick={() => setSelectedPartId(isSelected ? null : part.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer transition-colors group ${isSelected
                    ? 'bg-accent text-accent-foreground'
                    : 'hover:bg-accent hover:text-accent-foreground'
                    }`}
                >
                  {/* Thumbnail */}
                  <div className="w-8 h-8 shrink-0 rounded border border-border overflow-hidden bg-muted">
                    {atlasUrl && imgSize.w > 1 && (
                      <AtlasThumb
                        atlasUrl={resolvedUrl}
                        region={part.uvRegion}
                        atlasW={imgSize.w}
                        atlasH={imgSize.h}
                      />
                    )}
                  </div>

                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="truncate font-medium">{part.label}</span>
                    <span className="text-muted-foreground text-[10px]">
                      {Math.round(part.uvRegion.width)}×{Math.round(part.uvRegion.height)}px · {part.vertices.length}v
                    </span>
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5 opacity-0 group-hover:opacity-100 hover:text-destructive shrink-0"
                    onClick={(e) => {
                      e.stopPropagation()
                      removePart(part.id)
                      if (selectedPartId === part.id) setSelectedPartId(null)
                    }}
                  >
                    <RiDeleteBinLine className="w-3 h-3" />
                  </Button>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function AtlasThumb({
  atlasUrl, region, atlasW, atlasH
}: {
  atlasUrl: string
  region: UVRegion
  atlasW: number
  atlasH: number
}) {
  const thumbSize = 32
  const scaleX = thumbSize / region.width
  const scaleY = thumbSize / region.height
  const scale = Math.min(scaleX, scaleY)

  return (
    <div className="relative overflow-hidden w-8 h-8 bg-muted">
      <img
        src={atlasUrl}
        crossOrigin="anonymous"
        alt=""
        draggable={false}
        style={{
          position: 'absolute',
          width: atlasW * scale,
          height: atlasH * scale,
          left: -region.x * scale,
          top: -region.y * scale,
          imageRendering: 'pixelated',
          userSelect: 'none',
        }}
      />
    </div>
  )
}