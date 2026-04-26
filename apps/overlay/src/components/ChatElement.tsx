import { useEffect, useState, useRef } from 'react'

type ChatMsg = {
  id: string
  author: string
  text: string
  role?: 'owner' | 'moderator' | 'member' | 'viewer'
}

// Mock messages buat preview
const MOCK_MESSAGES: ChatMsg[] = [
  { id: '1', author: 'IndokuDev',    text: 'Halo semuanya! 👋',                    role: 'owner' },
  { id: '2', author: 'ModeratorKu',  text: 'Selamat datang di stream!',             role: 'moderator' },
  { id: '3', author: 'Penonton123',  text: 'Wah keren banget avatarnya!',           role: 'viewer' },
  { id: '4', author: 'MemberSetia',  text: 'Udah nonton dari awal nih 🔥',         role: 'member' },
  { id: '5', author: 'RandomUser99', text: 'Pake apa nih buat VTuber-nya?',        role: 'viewer' },
  { id: '6', author: 'FanBerat',     text: 'Sumpah keren poll! GG WP',             role: 'viewer' },
  { id: '7', author: 'Supporter01',  text: '!commands',                             role: 'viewer' },
  { id: '8', author: 'IndokuDev',    text: 'Ini custom web app buatan sendiri 😎', role: 'owner' },
  { id: '9', author: 'NewFollower',  text: 'Baru follow, langsung suka vibes-nya!',role: 'viewer' },
  { id: '10',author: 'OldFan2021',   text: 'Lanjut terus kontennya bro 🙌',        role: 'member' },
]

const ROLE_COLORS: Record<string, string> = {
  owner:     '#f59e0b',
  moderator: '#4ade80',
  member:    '#60a5fa',
  viewer:    '#a78bfa',
}

// Simulate new messages masuk tiap beberapa detik (mock mode only)
function useMockChat() {
  const [messages, setMessages] = useState<ChatMsg[]>(MOCK_MESSAGES.slice(0, 5))
  const indexRef = useRef(5)

  useEffect(() => {
    const interval = setInterval(() => {
      const nextMsg = MOCK_MESSAGES[indexRef.current % MOCK_MESSAGES.length]
      const newMsg: ChatMsg = {
        ...nextMsg,
        id: `${Date.now()}-${indexRef.current}` // ID unik biar React gak confused
      }
      indexRef.current++

      setMessages(prev => {
        const updated = [...prev, newMsg]
        return updated.slice(-30) // keep last 30, jangan di-reset
      })
    }, 2000)

    return () => clearInterval(interval)
  }, [])

  return messages
}

export default function ChatElement({ broadcastId }: { broadcastId?: string }) {
  const isMock = !broadcastId
  const mockMessages = useMockChat()
  const [liveMessages, setLiveMessages] = useState<ChatMsg[]>([])
  const [pageToken, setPageToken] = useState<string | undefined>()
  const bottomRef = useRef<HTMLDivElement>(null)

  // Live YouTube chat polling
  useEffect(() => {
    if (!broadcastId) return
    let timeout: ReturnType<typeof setTimeout>

    async function poll() {
      try {
        const url = `/api/youtube/chat/${broadcastId}${pageToken ? `?pageToken=${pageToken}` : ''}`
        const res = await fetch(url)
        const data = await res.json()

        if (data.messages?.length) {
          const newMsgs: ChatMsg[] = data.messages.map((m: any) => ({
            id: m.id,
            author: m.authorDetails?.displayName ?? 'Unknown',
            text: m.snippet?.displayMessage ?? '',
            role: m.authorDetails?.isChatOwner ? 'owner'
                : m.authorDetails?.isChatModerator ? 'moderator'
                : m.authorDetails?.isSponsor ? 'member'
                : 'viewer'
          }))
          setLiveMessages(prev => [...prev, ...newMsgs].slice(-50))
          setPageToken(data.nextPageToken)
        }
        timeout = setTimeout(poll, data.pollingIntervalMillis ?? 5000)
      } catch {
        timeout = setTimeout(poll, 10000)
      }
    }

    poll()
    return () => clearTimeout(timeout)
  }, [broadcastId])

  const messages = isMock ? mockMessages : liveMessages

  // Auto scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
      <div className="flex-1 overflow-y-auto py-2 px-2 flex flex-col gap-1.5"
        style={{ scrollbarWidth: 'none' }}
      >
        {messages.map((msg) => (
          <div key={msg.id} className="flex gap-1.5 text-xs leading-snug items-start">
            <div className="min-w-0">
              <span className="font-semibold mr-1"
                style={{ color: ROLE_COLORS[msg.role ?? 'viewer'] }}
              >
                {msg.author}:
              </span>
              <span>
                {msg.text}
              </span>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
  )
}