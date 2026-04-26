import { useRef, useEffect, useState, useCallback } from 'react'
import { useRigStore } from '../../store/useRigStore'
import { autoWeightPaint } from '../../lib/meshUtils'
import { v4 as uuid } from 'uuid'
import type { Bone } from '@vtuber/shared-types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RiCursorLine, RiMagicLine, RiEyeLine, RiGridLine, RiDeleteBinLine } from 'react-icons/ri'
import { PiBone } from 'react-icons/pi'

const SERVER = 'http://localhost:3001'
function resolveUrl(url: string): string {
  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('http')) return url
  return `${SERVER}${url}`
}

type EditorMode = 'select' | 'bone'

export default function MeshEditor() {
  const {
    activeRig, selectedPartId, setSelectedPartId,
    updatePart, showMesh, setShowMesh, showBones, setShowBones
  } = useRigStore()

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<EditorMode>('select')
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null)
  const [draggingBone, setDraggingBone] = useState<{ id: string; part: 'head' | 'tail' } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const panRef = useRef(false)
  const lastMouseRef = useRef({ x: 0, y: 0 })
  const spaceRef = useRef(false)

  const part = activeRig?.parts.find((p) => p.id === selectedPartId)
  const atlasUrl = activeRig?.textureAtlasUrl ? resolveUrl(activeRig.textureAtlasUrl) : null

  // Canvas fills container
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 })
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setCanvasSize({ w: el.clientWidth, h: el.clientHeight })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const CW = canvasSize.w
  const CH = canvasSize.h

  // Space key for pan
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space') { spaceRef.current = true; e.preventDefault() } }
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') spaceRef.current = false }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    let rafId: number

    function draw() {
      ctx.clearRect(0, 0, CW, CH)
      drawCheckerboard(ctx, CW, CH)

      ctx.save()
      ctx.translate(CW / 2 + pan.x, CH / 2 + pan.y)
      ctx.scale(zoom, zoom)

      if (!part) {
        ctx.fillStyle = 'rgba(255,255,255,0.1)'
        ctx.font = '14px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('Select a part from the list', 0, 0)
        ctx.restore()
        rafId = requestAnimationFrame(draw)
        return
      }

      // Draw texture
      if (atlasUrl) {
        const img = getImage(atlasUrl)
        if (img && img.complete && img.naturalWidth > 0) {
          const r = part.uvRegion
          // Draw texture patch directly mapped to vertex bounds
          ctx.save()

          // Build clipping region from mesh outline
          if (part.triangles.length > 0) {
            ctx.beginPath()
            for (const [a, b, c] of part.triangles) {
              const va = part.vertices[a]
              const vb = part.vertices[b]
              const vc = part.vertices[c]
              if (!va || !vb || !vc) continue
              ctx.moveTo(va.x, va.y)
              ctx.lineTo(vb.x, vb.y)
              ctx.lineTo(vc.x, vc.y)
              ctx.closePath()
            }
            ctx.clip()
          }

          // Draw atlas cropped to this region, positioned at vertex origin
          const x0 = part.vertices[0]?.x ?? -r.width / 2
          const y0 = part.vertices[0]?.y ?? -r.height / 2
          ctx.drawImage(img, r.x, r.y, r.width, r.height, x0, y0, r.width, r.height)
          ctx.restore()
        }
      }

      // Mesh wireframe
      if (showMesh && part.triangles.length > 0) {
        ctx.strokeStyle = 'rgba(99,102,241,0.5)'
        ctx.lineWidth = 0.8 / zoom
        for (const [a, b, c] of part.triangles) {
          const va = part.vertices[a]
          const vb = part.vertices[b]
          const vc = part.vertices[c]
          if (!va || !vb || !vc) continue
          ctx.beginPath()
          ctx.moveTo(va.x, va.y)
          ctx.lineTo(vb.x, vb.y)
          ctx.lineTo(vc.x, vc.y)
          ctx.closePath()
          ctx.stroke()
        }
        // Vertices
        ctx.fillStyle = 'rgba(99,102,241,0.7)'
        for (const v of part.vertices) {
          ctx.beginPath()
          ctx.arc(v.x, v.y, 2.5 / zoom, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Bones
      if (showBones && part.bones.length > 0) {
        for (const bone of part.bones) {
          const isSelected = bone.id === selectedBoneId

          // Bone line
          ctx.beginPath()
          ctx.moveTo(bone.headX, bone.headY)
          ctx.lineTo(bone.tailX, bone.tailY)
          ctx.strokeStyle = isSelected ? '#f59e0b' : 'rgba(251,191,36,0.8)'
          ctx.lineWidth = (isSelected ? 3 : 2) / zoom
          ctx.stroke()

          // Head dot (tip)
          ctx.beginPath()
          ctx.arc(bone.headX, bone.headY, 6 / zoom, 0, Math.PI * 2)
          ctx.fillStyle = isSelected ? '#f59e0b' : '#fbbf24'
          ctx.fill()
          ctx.strokeStyle = 'white'
          ctx.lineWidth = 1.5 / zoom
          ctx.stroke()

          // Tail dot (root)
          ctx.beginPath()
          ctx.arc(bone.tailX, bone.tailY, 4 / zoom, 0, Math.PI * 2)
          ctx.fillStyle = '#92400e'
          ctx.fill()
          ctx.strokeStyle = '#fbbf24'
          ctx.lineWidth = 1.5 / zoom
          ctx.stroke()

          // Label
          ctx.fillStyle = isSelected ? '#f59e0b' : 'rgba(251,191,36,0.7)'
          ctx.font = `${11 / zoom}px monospace`
          ctx.textAlign = 'left'
          ctx.fillText(bone.label, bone.headX + 8 / zoom, bone.headY - 4 / zoom)
        }
      }

      ctx.restore()
      rafId = requestAnimationFrame(draw)
    }

    draw()
    return () => cancelAnimationFrame(rafId)
  }, [part, atlasUrl, showMesh, showBones, selectedBoneId, zoom, pan, CW, CH])

  function screenToWorld(sx: number, sy: number) {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    const scaleX = CW / rect.width
    const scaleY = CH / rect.height
    const mx = (sx - rect.left) * scaleX
    const my = (sy - rect.top) * scaleY
    return {
      x: (mx - CW / 2 - pan.x) / zoom,
      y: (my - CH / 2 - pan.y) / zoom,
    }
  }

  function hitTestBone(wx: number, wy: number) {
    if (!part) return null
    for (const bone of part.bones) {
      if (Math.hypot(wx - bone.headX, wy - bone.headY) < 10 / zoom)
        return { id: bone.id, part: 'head' as const }
      if (Math.hypot(wx - bone.tailX, wy - bone.tailY) < 10 / zoom)
        return { id: bone.id, part: 'tail' as const }
    }
    return null
  }

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Pan: space+drag or middle click
    if (spaceRef.current || e.button === 1) {
      panRef.current = true
      lastMouseRef.current = { x: e.clientX, y: e.clientY }
      e.preventDefault()
      return
    }
    if (e.button !== 0 || !part) return

    const { x, y } = screenToWorld(e.clientX, e.clientY)
    const hit = hitTestBone(x, y)

    if (hit) {
      setSelectedBoneId(hit.id)
      setDraggingBone(hit)
      return
    }

    if (mode === 'bone') {
      const newBone: Bone = {
        id: uuid(),
        label: `bone_${part.bones.length + 1}`,
        headX: x, headY: y,
        tailX: x, tailY: y + 50,
        parentId: selectedBoneId,
        length: 50,
      }
      updatePart(part.id, { bones: [...part.bones, newBone] })
      setSelectedBoneId(newBone.id)
    } else {
      setSelectedBoneId(null)
    }
  }, [mode, part, selectedBoneId, zoom, pan])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (panRef.current) {
      setPan((p) => ({
        x: p.x + e.clientX - lastMouseRef.current.x,
        y: p.y + e.clientY - lastMouseRef.current.y,
      }))
      lastMouseRef.current = { x: e.clientX, y: e.clientY }
      return
    }
    if (!draggingBone || !part) return
    const { x, y } = screenToWorld(e.clientX, e.clientY)
    updatePart(part.id, {
      bones: part.bones.map((b) => {
        if (b.id !== draggingBone.id) return b
        return draggingBone.part === 'head'
          ? { ...b, headX: x, headY: y }
          : { ...b, tailX: x, tailY: y }
      })
    })
  }, [draggingBone, part, zoom, pan])

  const handleMouseUp = useCallback(() => {
    panRef.current = false
    setDraggingBone(null)
  }, [])

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    setZoom((z) => Math.max(0.1, Math.min(8, z * delta)))
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  }, [handleWheel])

  function autoWeights() {
    if (!part || part.bones.length === 0) return
    const weights = autoWeightPaint(part.vertices, part.bones)
    updatePart(part.id, { weights })
  }

  function resetView() {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  // Auto-fit part on selection
  useEffect(() => {
    if (!part) return
    if (part.uvRegion) {
      const fitZoom = Math.min(
        (CW * 0.7) / part.uvRegion.width,
        (CH * 0.7) / part.uvRegion.height
      )
      setZoom(Math.max(0.1, Math.min(4, fitZoom)))
      setPan({ x: 0, y: 0 })
    }
  }, [selectedPartId])

  const cursor = panRef.current ? 'grabbing' : spaceRef.current ? 'grab' : mode === 'bone' ? 'crosshair' : 'default'

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Toolbar */}
      <div className="border-b border-border px-4 py-2 flex items-center gap-2 shrink-0 flex-wrap">
        <Button size="sm" variant={mode === 'select' ? 'default' : 'outline'} onClick={() => setMode('select')}>
          <RiCursorLine className="w-3.5 h-3.5 mr-1" />
          Select
        </Button>
        <Button size="sm" variant={mode === 'bone' ? 'default' : 'outline'} onClick={() => setMode('bone')}>
          <PiBone className="w-3.5 h-3.5 mr-1" />
          Add Bone
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button size="sm" variant={showMesh ? 'default' : 'outline'} onClick={() => setShowMesh(!showMesh)}>
          <RiGridLine className="w-3.5 h-3.5 mr-1" />
          Mesh
        </Button>
        <Button size="sm" variant={showBones ? 'default' : 'outline'} onClick={() => setShowBones(!showBones)}>
          <RiEyeLine className="w-3.5 h-3.5 mr-1" />
          Bones
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button size="sm" variant="outline" onClick={autoWeights} disabled={!part || part.bones.length === 0}>
          <RiMagicLine className="w-3.5 h-3.5 mr-1" />
          Auto Weights
        </Button>
        <Button size="sm" variant="ghost" onClick={resetView}>
          Reset View
        </Button>

        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">{Math.round(zoom * 100)}%</span>
          <span className="text-xs text-muted-foreground">
            {part
              ? `${part.label} — ${part.bones.length} bones`
              : 'Select a part from the left list'}
          </span>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Canvas — fills available space */}
        <div ref={containerRef} className="flex-1 overflow-hidden relative bg-muted/10">
          <canvas
            ref={canvasRef}
            width={CW}
            height={CH}
            className="absolute inset-0 w-full h-full"
            style={{ cursor }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onContextMenu={(e) => e.preventDefault()}
          />
          {/* Hint overlay */}
          <div className="absolute bottom-3 left-3 text-[10px] text-muted-foreground bg-background/60 backdrop-blur px-2 py-1 rounded pointer-events-none">
            Space+drag = pan · Scroll = zoom · Click bone head/tail to drag
          </div>
        </div>

        {/* Bone list panel */}
        <div className="w-52 border-l border-border overflow-y-auto bg-background flex flex-col shrink-0">
          <div className="px-3 py-2 border-b border-border">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Bones {part ? `(${part.bones.length})` : ''}
            </span>
          </div>

          {(!part || part.bones.length === 0) ? (
            <p className="text-xs text-muted-foreground text-center mt-4 px-3 leading-relaxed">
              {part
                ? 'No bones yet.\nSwitch to "Add Bone" and click on the mesh.'
                : 'Select a part first.'}
            </p>
          ) : (
            part.bones.map((bone) => (
              <div
                key={bone.id}
                onClick={() => setSelectedBoneId(bone.id)}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 cursor-pointer text-xs transition-colors group',
                  'hover:bg-accent hover:text-accent-foreground',
                  selectedBoneId === bone.id && 'bg-accent text-accent-foreground'
                )}
              >
                <PiBone className="w-3.5 h-3.5 text-yellow-500 shrink-0" />
                <span className="flex-1 truncate">{bone.label}</span>
                <Button
                  variant="ghost" size="icon"
                  className="h-5 w-5 hover:text-destructive opacity-0 group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (!part) return
                    updatePart(part.id, { bones: part.bones.filter((b) => b.id !== bone.id) })
                    if (selectedBoneId === bone.id) setSelectedBoneId(null)
                  }}
                >
                  <RiDeleteBinLine className="w-3 h-3" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

// Image cache with crossOrigin support
const imgCache = new Map<string, HTMLImageElement>()
function getImage(url: string): HTMLImageElement | null {
  if (imgCache.has(url)) return imgCache.get(url)!
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => imgCache.set(url, img)
  img.onerror = () => console.warn('Failed to load:', url)
  img.src = url
  return null // return null until loaded, next frame will pick it up
}

function drawCheckerboard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const s = 20
  for (let x = 0; x < w; x += s) {
    for (let y = 0; y < h; y += s) {
      const isEven = ((x / s) + (y / s)) % 2 === 0
      ctx.fillStyle = isEven ? 'hsl(var(--muted)/0.4)' : 'hsl(var(--muted)/0.2)'
      ctx.fillRect(x, y, s, s)
    }
  }
}