import { useRigStore } from '../../store/useRigStore'
import type { RigMapping } from '@vtuber/shared-types'
import { Button } from '@/components/ui'
import { Label } from '@/components/ui'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { detectPreset } from '../../lib/presets'

const LANDMARKS = ['yaw', 'pitch', 'roll', 'jawOpen', 'eyeBlinkL', 'eyeBlinkR', 'mouthSmile'] as const
const PROPERTIES = ['rotation', 'x', 'y', 'scaleX', 'scaleY'] as const

// Slider + editable number combo
function NumField({
  label, value, onChange, min = -999, max = 999, step = 0.01
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <Label className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</Label>
        <input
          type="number"
          value={Number(value.toFixed(3))}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
            const v = parseFloat(e.target.value)
            if (!isNaN(v)) onChange(v)
          }}
          className="text-[10px] bg-muted/20 border border-border rounded px-1.5 py-0.5 w-20 text-right focus:outline-none focus:border-primary"
        />
      </div>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 accent-primary cursor-pointer"
      />
    </div>
  )
}

export default function PartProperties() {
  const { activeRig, selectedPartId, updatePart } = useRigStore()
  const part = activeRig?.parts.find((p) => p.id === selectedPartId)
  const preset = part?.label ? detectPreset(part.label) : null

  if (!part) {
    return (
      <div className="p-4 text-xs text-center mt-8 text-muted-foreground">
        Click a part in canvas or list to edit
      </div>
    )
  }

  function updateMapping(index: number, updates: Partial<RigMapping>) {
    if (!part) return
    const mappings = [...part.mappings]
    mappings[index] = { ...mappings[index], ...updates }
    updatePart(part.id, { mappings })
  }

  function addMapping() {
    if (!part) return
    const newMapping: RigMapping = {
      landmark: 'yaw',
      property: 'rotation',
      sensitivity: 1,
      lerp: 0.1,
      clamp: { min: -1, max: 1 }
    }
    updatePart(part.id, { mappings: [...part.mappings, newMapping] })
  }

  function removeMapping(index: number) {
    if (!part) return
    updatePart(part.id, { mappings: part.mappings.filter((_, i) => i !== index) })
  }

  return (
    <div className="p-4 flex flex-col gap-4 overflow-y-auto h-full">
      {/* Part name + z-index */}
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium truncate">{part.label}</p>
        <span className="text-[10px] text-muted-foreground">z:{part.zIndex}</span>
      </div>

      {/* Auto preset */}
      {preset && (
        <button
          onClick={() => updatePart(part.id, { mappings: preset })}
          className="text-[10px] px-2 py-1 rounded bg-primary/10 border border-primary/30 text-primary hover:bg-primary/20 transition-colors w-full text-left"
        >
          ✨ Apply Preset for "{part.label}"
        </button>
      )}

      {/* Anchor */}
      <div className="flex flex-col gap-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Anchor</Label>
        <NumField label="X" value={part.anchor.x} min={0} max={1} step={0.01}
          onChange={(v) => updatePart(part.id, { anchor: { ...part.anchor, x: v } })} />
        <NumField label="Y" value={part.anchor.y} min={0} max={1} step={0.01}
          onChange={(v) => updatePart(part.id, { anchor: { ...part.anchor, y: v } })} />
      </div>

      {/* Offset */}
      <div className="flex flex-col gap-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Offset</Label>
        <NumField label="X" value={part.offset.x} min={-800} max={800} step={1}
          onChange={(v) => updatePart(part.id, { offset: { ...part.offset, x: v } })} />
        <NumField label="Y" value={part.offset.y} min={-800} max={800} step={1}
          onChange={(v) => updatePart(part.id, { offset: { ...part.offset, y: v } })} />
      </div>

      {/* Scale */}
      <div className="flex flex-col gap-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Scale</Label>
        <NumField label="X" value={(part as any).scale?.x ?? 1} min={0.01} max={10} step={0.01}
          onChange={(v) => updatePart(part.id, { scale: { x: v, y: (part as any).scale?.y ?? 1 } } as any)} />
        <NumField label="Y" value={(part as any).scale?.y ?? 1} min={0.01} max={10} step={0.01}
          onChange={(v) => updatePart(part.id, { scale: { x: (part as any).scale?.x ?? 1, y: v } } as any)} />
      </div>

      {/* Z-Index */}
      <div className="flex flex-col gap-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Layer Order</Label>
        <NumField label="Z" value={part.zIndex} min={0} max={50} step={1}
          onChange={(v) => updatePart(part.id, { zIndex: Math.round(v) })} />
      </div>

      {/* Parent */}
      <div className="flex flex-col gap-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Parent</Label>
        <Select
          value={part.parentId ?? '__none__'}
          onValueChange={(v) => updatePart(part.id, { parentId: v === '__none__' ? null : v })}
        >
          <SelectTrigger className="h-7 text-xs">
            <SelectValue placeholder="No parent" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__" className="text-xs">No parent</SelectItem>
            {activeRig?.parts
              .filter((p) => p.id !== part.id)
              .map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-xs">
                  {p.label}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      {/* Mappings */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Mappings</Label>
          <Button variant="ghost" className="text-xs h-6 px-2" onClick={addMapping}>
            + Add
          </Button>
        </div>

        {part.mappings.length === 0 && (
          <p className="text-[10px] text-muted-foreground text-center py-2">
            No mappings yet. Add one or use Auto Preset.
          </p>
        )}

        {part.mappings.map((m, i) => (
          <div key={i} className="bg-muted/10 rounded-lg p-3 flex flex-col gap-3 border border-border">
            <div className="flex gap-2 items-center">
              <Select value={m.landmark} onValueChange={(v) => updateMapping(i, { landmark: v as any })}>
                <SelectTrigger className="h-7 text-xs flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANDMARKS.map((l) => (
                    <SelectItem key={l} value={l} className="text-xs">{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-muted-foreground text-xs">→</span>
              <Select value={m.property} onValueChange={(v) => updateMapping(i, { property: v as any })}>
                <SelectTrigger className="h-7 text-xs flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROPERTIES.map((p) => (
                    <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                onClick={() => removeMapping(i)}
                className="text-muted-foreground hover:text-destructive text-xs px-1 shrink-0"
              >✕</button>
            </div>

            <NumField label="Sensitivity" value={m.sensitivity} min={-10} max={10} step={0.01}
              onChange={(v) => updateMapping(i, { sensitivity: v })} />
            <NumField label="Smoothing (lerp)" value={m.lerp} min={0.01} max={1} step={0.01}
              onChange={(v) => updateMapping(i, { lerp: v })} />
            <div className="grid grid-cols-2 gap-2">
              <NumField label="Clamp Min" value={m.clamp.min} min={-20} max={0} step={0.1}
                onChange={(v) => updateMapping(i, { clamp: { ...m.clamp, min: v } })} />
              <NumField label="Clamp Max" value={m.clamp.max} min={0} max={20} step={0.1}
                onChange={(v) => updateMapping(i, { clamp: { ...m.clamp, max: v } })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}