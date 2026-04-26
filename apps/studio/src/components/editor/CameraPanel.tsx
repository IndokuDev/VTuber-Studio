import { useRigStore } from '../../store/useRigStore'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { RiCameraLine, RiMicLine } from 'react-icons/ri'

export default function CameraPanel() {
  const { cameras, mics, selectedCameraId, selectedMicId, setSelectedCameraId, setSelectedMicId, faceData } = useRigStore()

  return (
    <div className="border-t border-border p-3 flex flex-col gap-3 shrink-0 bg-background">
      <Label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Devices</Label>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <RiCameraLine className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Camera</span>
        </div>
        <Select value={selectedCameraId ?? ''} onValueChange={setSelectedCameraId}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Select camera" />
          </SelectTrigger>
          <SelectContent>
            {cameras.length === 0 && (
              <SelectItem value="__none__" disabled className="text-xs">No cameras found</SelectItem>
            )}
            {cameras.map((c) => (
              <SelectItem key={c.deviceId} value={c.deviceId} className="text-xs">
                {c.label || `Camera ${c.deviceId.slice(0, 6)}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <RiMicLine className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Microphone</span>
        </div>
        <Select value={selectedMicId ?? ''} onValueChange={setSelectedMicId}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Select mic" />
          </SelectTrigger>
          <SelectContent>
            {mics.length === 0 && (
              <SelectItem value="__none__" disabled className="text-xs">No mics found</SelectItem>
            )}
            {mics.map((m) => (
              <SelectItem key={m.deviceId} value={m.deviceId} className="text-xs">
                {m.label || `Mic ${m.deviceId.slice(0, 6)}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {faceData && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-1">
          {Object.entries(faceData).map(([key, val]) => (
            <div key={key} className="flex items-center gap-1.5">
              <div className="w-10 h-1 bg-secondary rounded-full overflow-hidden shrink-0">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-75"
                  style={{ width: `${Math.abs(Number(val)) * 100}%` }}
                />
              </div>
              <span className="text-muted-foreground text-[10px] truncate">{key}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}