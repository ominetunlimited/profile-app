import { NetworkPipeline } from './NetworkPipeline'
import { useState } from 'react'
import { listConversations, startConversationWith, useChatVersion } from '@/app/messageStore'
import { findAccountByEmail } from '@/app/demoAccountStore'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { ChatThread } from './ChatThread'
import { InboxView, type Meta, type Row } from './InboxView'
import { InterviewRooms } from './InterviewRooms'

export function Inbox({ owner, activeId, onOpen }: { owner: string; activeId: string | null; onOpen: (id: string | null) => void }) {
  useChatVersion()
  const key = `profile.pipeline.${owner}`
  const [meta, setMeta] = useState<Record<string, Meta>>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? '{}') } catch { return {} }
  })
  const onMeta = (id: string, patch: Meta) =>
    setMeta((old) => {
      const next = { ...old, [id]: { ...old[id], ...patch } }
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* storage full or blocked */ }
      return next
    })
  const rows: Row[] = listConversations()
    .filter((c) => c.lastMessage !== null && !c.conversationId.startsWith('community:'))
    .map((c) => {
      const name = findAccountByEmail(c.otherEmail)?.legalName ?? c.otherEmail
      const last = c.lastMessage!
      return {
        id: c.conversationId, name, at: last.sentAt, unread: c.unreadCount, archived: c.archived,
        mine: last.senderEmail === owner.toLowerCase(), seen: !!c.otherLastReadAt && c.otherLastReadAt >= last.sentAt,
        preview: last.deleted ? 'Message deleted' : last.text || 'Attachment',
        avatar: <UserAvatar ownerEmail={c.otherEmail} name={name} size={40} />,
      }
    })
  return (
    <InboxView rows={rows} meta={meta} activeId={activeId} onOpen={onOpen} onMeta={onMeta} extra={<><NetworkPipeline owner={owner} onMessage={(email) => void startConversationWith(email).then(onOpen)} /><InterviewRooms /></>}
      onDraft={(text) => window.dispatchEvent(new CustomEvent('profile:draft', { detail: text }))}
      thread={activeId
        ? <ChatThread embedded ownerEmail={owner} conversationId={activeId} onBack={() => onOpen(null)} />
        : <div className="chat-canvas flex h-full items-center justify-center p-8 text-center text-sm text-text-1">Select a conversation to read and reply.</div>} />
  )
}
