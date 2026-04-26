import { useRigStore } from '../../store/useRigStore'
import { cn } from '@/lib/utils'
import { RiEyeLine, RiEyeOffLine, RiDeleteBinLine, RiDragMoveLine } from 'react-icons/ri'
import { Button } from '@/components/ui/button'

export default function PartsList() {
  const {
    activeRig, removePart, selectedPartId, setSelectedPartId,
    canvasPartIds, addToCanvas, removeFromCanvas, togglePartVisible
  } = useRigStore()

  const parts = activeRig?.parts ?? []
  const sorted = [...parts].sort((a, b) => b.zIndex - a.zIndex)

  function handleDragStart(e: React.DragEvent, partId: string) {
    e.dataTransfer.setData('partId', partId)
    e.dataTransfer.effectAllowed = 'copy'
  }

  return (
    <div className="flex flex-col flex-1 overflow-hidden bg-background">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Parts ({parts.length})
        </span>
        <span className="text-[10px] text-muted-foreground">drag to canvas</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {parts.length === 0 && (
          <p className="text-muted-foreground text-xs text-center mt-6 px-3">
            Define parts in UV Mapper first
          </p>
        )}

        {sorted.map((part) => {
          const isSelected = selectedPartId === part.id
          // Fix: canvasPartIds is string[], use .includes() not .has()
          const isOnCanvas = Array.isArray(canvasPartIds)
            ? canvasPartIds.includes(part.id)
            : (canvasPartIds as any).has?.(part.id) ?? false
          const isVisible = part.visible !== false

          return (
            <div
              key={part.id}
              draggable
              onDragStart={(e) => handleDragStart(e, part.id)}
              onClick={() => setSelectedPartId(part.id)}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-colors group',
                'hover:bg-accent hover:text-accent-foreground',
                isSelected && 'bg-accent text-accent-foreground',
                !isVisible && 'opacity-40'
              )}
            >
              <RiDragMoveLine className="w-3.5 h-3.5 text-muted-foreground shrink-0 cursor-grab" />
              <div className="flex flex-col flex-1 min-w-0">
                <span className="text-xs truncate">{part.label}</span>
                <span className="text-[10px] text-muted-foreground">
                  {part.vertices?.length ?? 0}v · {part.triangles?.length ?? 0}t · {part.bones?.length ?? 0} bones
                </span>
              </div>
              <div
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
                  isOnCanvas ? 'bg-primary' : 'bg-muted-foreground/30'
                )}
                title={isOnCanvas ? 'On canvas' : 'Not on canvas'}
              />
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button
                  variant="ghost" size="icon" className="h-5 w-5"
                  onClick={(e) => { e.stopPropagation(); togglePartVisible(part.id) }}
                  title={isVisible ? 'Hide' : 'Show'}
                >
                  {isVisible ? <RiEyeLine className="w-3 h-3" /> : <RiEyeOffLine className="w-3 h-3" />}
                </Button>
                <Button
                  variant="ghost" size="icon" className="h-5 w-5 hover:text-destructive"
                  onClick={(e) => { e.stopPropagation(); removePart(part.id) }}
                  title="Delete"
                >
                  <RiDeleteBinLine className="w-3 h-3" />
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}