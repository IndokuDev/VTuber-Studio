import { useRef, useEffect, useState, useCallback } from 'react'
import { useRigStore } from '../../store/useRigStore'
import { autoWeightPaint } from '../../lib/meshUtils'
import { v4 as uuid } from 'uuid'
import type { Bone } from '@vtuber/shared-types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  RiCursorLine, RiMagicLine, RiEyeLine, RiGridLine, RiDeleteBinLine
} from 'react-icons/ri'
import { PiBone } from 'react-icons/pi'

type EditorMode = 'select' | 'bone'

export default function MeshEditor() {
  const {
    activeRig, selectedPartId, setSelectedPartId,
    updatePart, showMesh, setShowMesh, showBones, setShowBones
  } = useRigStore()

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<EditorMode>('select')
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null)
  const [draggingBone, setDraggingBone] = useState<{ id: string; part: 'head' | 'tail' } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const panRef = useRef(false)
  const lastMouseRef = useRef({ x: 0, y: 0 })

  const part = activeRig?.parts.find((p) => p.id === selectedPartId)
  const atlasUrl = activeRig?.textureAtlasUrl

  // Canvas size
  const CW = 640, CH = 480

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    let rafId: number

    function draw() {
      ctx.clearRect(0, 0, CW, CH)

      // Background
      drawCheckerboard(ctx, CW, CH)

      ctx.save()
      ctx.translate(CW / 2 + pan.x, CH / 2 + pan.y)
      ctx.scale(zoom, zoom)

      if (!part) {
        ctx.restore()
        rafId = requestAnimationFrame(draw)
        return
      }

      // Draw texture patch for this part
      if (atlasUrl) {
        const img = getImage(atlasUrl)
        if (img && img.complete) {
          // Clip to part region and draw
          ctx.save()
          // Create clipping path from triangles
          for (const [a, b, c] of part.triangles) {
            ctx.beginPath()
            ctx.moveTo(part.vertices[a].x, part.vertices[a].y)
            ctx.lineTo(part.vertices[b].x, part.vertices[b].y)
            ctx.lineTo(part.vertices[c].x, part.vertices[c].y)
            ctx.closePath()
          }
          // Draw image mapped to UV
          const r = part.uvRegion
          const w = part.vertices[part.vertices.length - 1].x - part.vertices[0].x
          const h = part.vertices[part.vertices.length - 1].y - part.vertices[0].y
          ctx.drawImage(
            img,
            r.x, r.y, r.width, r.height,
            part.vertices[0].x, part.vertices[0].y,
            r.width, r.height
          )
          ctx.restore()
        }
      }

      // Draw mesh wireframe
      if (showMesh) {
        ctx.strokeStyle = 'rgba(99, 102, 241, 0.4)'
        ctx.lineWidth = 0.5 / zoom
        for (const [a, b, c] of part.triangles) {
          ctx.beginPath()
          ctx.moveTo(part.vertices[a].x, part.vertices[a].y)
          ctx.lineTo(part.vertices[b].x, part.vertices[b].y)
          ctx.lineTo(part.vertices[c].x, part.vertices[c].y)
          ctx.closePath()
          ctx.stroke()
        }

        // Vertices
        for (const v of part.vertices) {
          ctx.beginPath()
          ctx.arc(v.x, v.y, 2 / zoom, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(99, 102, 241, 0.6)'
          ctx.fill()
        }
      }

      // Draw bones
      if (showBones) {
        for (const bone of part.bones) {
          const isSelected = bone.id === selectedBoneId
          const dx = bone.tailX - bone.headX
          const dy = bone.tailY - bone.headY
          const len = Math.hypot(dx, dy)

          // Bone body
          ctx.beginPath()
          ctx.moveTo(bone.headX, bone.headY)
          ctx.lineTo(bone.tailX, bone.tailY)
          ctx.strokeStyle = isSelected ? '#f59e0b' : '#fbbf24'
          ctx.lineWidth = (isSelected ? 3 : 2) / zoom
          ctx.stroke()

          // Head (tip)
          ctx.beginPath()
          ctx.arc(bone.headX, bone.headY, 5 / zoom, 0, Math.PI * 2)
          ctx.fillStyle = isSelected ? '#f59e0b' : '#fbbf24'
          ctx.fill()
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 1.5 / zoom
          ctx.stroke()

          // Tail (root)
          ctx.beginPath()
          ctx.arc(bone.tailX, bone.tailY, 4 / zoom, 0, Math.PI * 2)
          ctx.fillStyle = '#78350f'
          ctx.fill()
          ctx.strokeStyle = '#fbbf24'
          ctx.lineWidth = 1.5 / zoom
          ctx.stroke()

          // Label
          if (isSelected) {
            ctx.fillStyle = 'rgba(245,158,11,0.9)'
            ctx.font = `${10 / zoom}px monospace`
            ctx.fillText(bone.label, bone.headX + 6 / zoom, bone.headY - 4 / zoom)
          }
        }
      }

      ctx.restore()
      rafId = requestAnimationFrame(draw)
    }

    draw()
    return () => cancelAnimationFrame(rafId)
  }, [part, atlasUrl, showMesh, showBones, selectedBoneId, zoom, pan])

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
      if (Math.hypot(wx - bone.headX, wy - bone.headY) < 8 / zoom) return { id: bone.id, part: 'head' as const }
      if (Math.hypot(wx - bone.tailX, wy - bone.tailY) < 8 / zoom) return { id: bone.id, part: 'tail' as const }
    }
    return null
  }

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      panRef.current = true
      lastMouseRef.current = { x: e.clientX, y: e.clientY }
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
      // Place new bone
      const newBone: Bone = {
        id: uuid(),
        label: `bone_${part.bones.length + 1}`,
        headX: x,
        headY: y,
        tailX: x,
        tailY: y + 40,
        parentId: selectedBoneId,
        length: 40,
      }
      updatePart(part.id, { bones: [...part.bones, newBone] })
      setSelectedBoneId(newBone.id)
    } else {
      setSelectedBoneId(null)
    }
  }, [mode, part, selectedBoneId, zoom, pan])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (panRef.current) {
      setPan((p) => ({ x: p.x + e.clientX - lastMouseRef.current.x, y: p.y + e.clientY - lastMouseRef.current.y }))
      lastMouseRef.current = { x: e.clientX, y: e.clientY }
      return
    }
    if (!draggingBone || !part) return
    const { x, y } = screenToWorld(e.clientX, e.clientY)
    const updated = part.bones.map((b) => {
      if (b.id !== draggingBone.id) return b
      if (draggingBone.part === 'head') return { ...b, headX: x, headY: y }
      return { ...b, tailX: x, tailY: y }
    })
    updatePart(part.id, { bones: updated })
  }, [draggingBone, part, zoom, pan])

  const handleMouseUp = useCallback(() => {
    panRef.current = false
    setDraggingBone(null)
  }, [])

  function autoWeights() {
    if (!part) return
    const weights = autoWeightPaint(part.vertices, part.bones)
    updatePart(part.id, { weights })
  }

  function handleWheel(e: React.WheelEvent) {
    e.preventDefault()
    setZoom((z) => Math.max(0.2, Math.min(6, z * (e.deltaY > 0 ? 0.9 : 1.1))))
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Toolbar */}
      <div className="border-b border-border px-4 py-2 flex items-center gap-2 shrink-0">
        <Button
          size="sm" variant={mode === 'select' ? 'default' : 'outline'}
          onClick={() => setMode('select')}
        >
          <RiCursorLine className="w-3.5 h-3.5 mr-1" />
          Select
        </Button>
        <Button
          size="sm" variant={mode === 'bone' ? 'default' : 'outline'}
          onClick={() => setMode('bone')}
        >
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

        <span className="ml-auto text-xs text-muted-foreground">
          {part ? `${part.label} — ${part.bones.length} bones · ${part.weights.length} weights` : 'Select a part from the list'}
        </span>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Canvas */}
        <div className="flex-1 flex items-center justify-center bg-muted/20 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={CW}
            height={CH}
            className="rounded-lg border border-border"
            style={{ cursor: mode === 'bone' ? 'crosshair' : panRef.current ? 'grabbing' : 'default' }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            onContextMenu={(e) => e.preventDefault()}
          />
        </div>

        {/* Bone list panel */}
        <div className="w-52 border-l border-border overflow-y-auto bg-background flex flex-col">
          <div className="px-3 py-2 border-b border-border">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Bones {part ? `(${part.bones.length})` : ''}
            </span>
          </div>

          {part?.bones.map((bone) => (
            <div
              key={bone.id}
              onClick={() => setSelectedBoneId(bone.id)}
              className={cn(
                'flex items-center gap-2 px-3 py-2 cursor-pointer text-xs transition-colors',
                'hover:bg-accent hover:text-accent-foreground',
                selectedBoneId === bone.id && 'bg-accent text-accent-foreground'
              )}
            >
              <PiBone className="w-3.5 h-3.5 text-yellow-500 shrink-0" />
              <span className="flex-1 truncate">{bone.label}</span>
              <Button
                variant="ghost" size="icon" className="h-5 w-5 hover:text-destructive opacity-0 group-hover:opacity-100"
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
          ))}

          {(!part || part.bones.length === 0) && (
            <p className="text-xs text-muted-foreground text-center mt-4 px-3">
              {part ? 'No bones yet. Use "Add Bone" mode.' : 'Select a part first.'}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

const imgCache = new Map<string, HTMLImageElement>()
function getImage(url: string): HTMLImageElement | null {
  if (imgCache.has(url)) return imgCache.get(url)!
  const img = new Image(); img.src = url
  img.onload = () => imgCache.set(url, img)
  return img.complete ? img : null
}

function drawCheckerboard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const s = 16
  for (let x = 0; x < w; x += s)
    for (let y = 0; y < h; y += s) {
      ctx.fillStyle = ((x / s + y / s) % 2 === 0) ? 'hsl(var(--muted))' : 'hsl(var(--muted)/0.5)'
      ctx.fillRect(x, y, s, s)
    }
}