import { useOverlayStore } from '../store/useOverlayStore'
import AvatarRenderer from './AvatarRenderer'
import ChatElement from './ChatElement'
import ScreenElement from './ScreenElement'
import type { LayoutElement } from '@vtuber/shared-types'

export default function OverlayCanvas() {
  const { rigConfig } = useOverlayStore()
  const elements: LayoutElement[] = (rigConfig?.layout as any)?.elements ?? []
  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex)

  return (
    <div className="relative w-full h-full" style={{ background: 'transparent' }}>
      {sorted.map((el) => (
        <OverlayElement key={el.id} element={el} />
      ))}
      <ConnectionDot />
    </div>
  )
}

function OverlayElement({ element: el }: { element: LayoutElement }) {
  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${el.x}%`,
    top: `${el.y}%`,
    width: `${el.width}%`,
    height: `${el.height}%`,
    zIndex: el.zIndex,
    overflow: 'hidden',
  }

  return (
    <div style={style}>
      {el.type === 'background' && (
        el.backgroundImageBase64
          ? <img src={el.backgroundImageBase64} className="w-full h-full object-cover" alt="bg" />
          : <div className="w-full h-full bg-black" />
      )}
      {el.type === 'avatar'  && <AvatarRenderer />}
      {el.type === 'screen'  && <ScreenElement sourceLabel={el.screenSourceLabel} />}
      {el.type === 'chat'    && <ChatElement broadcastId={el.chatBroadcastId} />}
    </div>
  )
}

function ConnectionDot() {
  const { isConnected } = useOverlayStore()
  return (
    <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-30 hover:opacity-100 transition-opacity" style={{ zIndex: 9999 }}>
      <div className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`} />
      <span className="text-[10px] text-white font-mono">{isConnected ? 'live' : 'offline'}</span>
    </div>
  )
}