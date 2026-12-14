import { createPortal } from 'react-dom'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { useState } from 'react'
import { deleteMessage, getAttachments, getReactions, retrySend, discardFailed, toggleMessageReaction, type ChatMessage } from '@/app/messageStore'
import { REACTIONS } from '@/app/reactionStore'
import { REACTION_ICON } from '@/shared/ui/reactionIcons'
import { RichText } from './richText'
import { AttachmentView } from './AttachmentView'
import { CClock, CCopy, CForward, CMore, CReply, CSelect, CTicks, CTrash, CFlag } from './chatIcons'

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function MessageBubble({
  message,
  ownerEmail,
  quoted,
  otherLastReadAt,
  otherOnline,
  selectMode,
  selected,
  onToggleSelect,
  onReply,
  onForward,
  onReport,
  displayName,
  showSender = false,
}: {
  message: ChatMessage
  ownerEmail: string
  quoted: ChatMessage | undefined
  otherLastReadAt: string | null
  otherOnline: boolean
  selectMode: boolean
  selected: boolean
  onToggleSelect: () => void
  onReply: () => void
  onForward: () => void
  onReport: () => void
  displayName: (email: string) => string
  showSender?: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const mine = message.senderEmail.toLowerCase() === ownerEmail.toLowerCase()
  const deleted = Boolean(message.deletedAt)
  const attachments = getAttachments(message.id)
  const reactions = getReactions(message.id)
  const myReaction = reactions.find((r) => r.userEmail === ownerEmail.toLowerCase())?.type
  const grouped = REACTIONS.map((r) => ({ ...r, count: reactions.filter((x) => x.type === r.type).length })).filter((r) => r.count > 0)
  const read = mine && message.status === 'sent' && otherLastReadAt !== null && otherLastReadAt >= message.sentAt

  function status() {
    if (!mine) return null
    if (message.status === 'sending') return <span aria-label="Sending" className="inline-flex"><CClock size={12} /></span>
    if (message.status === 'failed') return <span aria-label="Failed" className="inline-flex font-bold text-danger">!</span>
    if (read) return <span aria-label="Read" className="inline-flex text-accent"><CTicks double size={15} /></span>
    if (otherOnline) return <span aria-label="Delivered" className="inline-flex"><CTicks double size={15} /></span>
    return <span aria-label="Sent" className="inline-flex"><CTicks size={15} /></span>
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch {
      /* clipboard unavailable */
    }
    setMenuOpen(false)
  }

  const name = mine ? 'You' : displayName(message.senderEmail)
  const act = (fn: () => void) => () => { fn(); setMenuOpen(false) }
  const actions = [
    { label: 'Reply', icon: <CReply size={20} />, run: act(onReply) },
    { label: 'Forward', icon: <CForward size={20} />, run: act(onForward) },
    ...(message.text ? [{ label: copied ? 'Copied' : 'Copy', icon: <CCopy size={20} />, run: copy }] : []),
    { label: 'Select', icon: <CSelect size={20} />, run: act(onToggleSelect) },
    mine ? { label: 'Delete', icon: <CTrash size={20} />, run: act(() => void deleteMessage(message)) } : { label: 'Report', icon: <CFlag size={20} />, run: act(onReport) },
  ]
  const usable = !deleted && message.status === 'sent' && !selectMode

  return (
    <div className={`group flex gap-3 rounded-xl px-1 py-1 ${selected ? 'bg-accent-soft' : ''}`} data-message-id={message.id}
      onContextMenu={(e) => { if (usable) { e.preventDefault(); setMenuOpen(true) } }}>
      {selectMode && <input type="checkbox" checked={selected} onChange={onToggleSelect} aria-label="Select message" className="mt-3 flex-none" />}
      <div className="flex-none"><UserAvatar ownerEmail={message.senderEmail} name={displayName(message.senderEmail)} size={36} /></div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13.5px] font-bold text-text-0">{showSender || !mine ? displayName(message.senderEmail) : name}</span>
          <span className="flex-none text-[11px] text-text-2">· {timeLabel(message.sentAt)}</span>
          <span className="flex-none text-text-2">{status()}</span>
          {usable && <button type="button" onClick={() => setMenuOpen(true)} aria-label="React, reply and more" className="ms-auto flex h-8 w-8 flex-none items-center justify-center rounded-full text-text-2 hover:bg-surface-sunken"><CMore size={18} /></button>}
        </div>
        <div className="break-words text-[14.5px] leading-relaxed text-text-0">
          {quoted && (
            <div className="my-1 rounded-r-lg border-s-[3px] border-accent bg-surface-sunken px-3 py-1.5 text-xs text-text-1">
              <div className="font-bold text-text-0">{displayName(quoted.senderEmail)}</div>
              <div className="line-clamp-2">{quoted.deletedAt ? 'Message deleted' : quoted.text || 'Attachment'}</div>
            </div>
          )}
          {deleted ? <span className="italic text-text-2">This message was deleted</span> : (
            <>
              {attachments.length > 0 && <div className="my-1 flex max-w-full flex-col gap-1.5">{attachments.map((a) => <AttachmentView key={a.id} attachment={a} />)}</div>}
              {message.kind === 'attachment' && attachments.length === 0 && message.status === 'sent' && <div className="text-xs text-text-2">Loading attachment…</div>}
              {message.text && <RichText text={message.text} />}
            </>
          )}
        </div>
        {grouped.length > 0 && !deleted && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {grouped.map((r) => {
              const Icon = REACTION_ICON[r.type]
              return (
                <button key={r.type} type="button" onClick={() => toggleMessageReaction(message.id, ownerEmail, r.type)} aria-label={`${r.label} ${r.count}`}
                  className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-semibold ${myReaction === r.type ? 'border-accent bg-accent-soft text-accent' : 'border-border text-text-1'}`}>
                  <Icon size={15} />{r.count}
                </button>
              )
            })}
          </div>
        )}
        {message.status === 'failed' && (
          <div className="mt-1 flex gap-3 text-xs">
            <span className="text-danger">Not sent.</span>
            <button type="button" className="font-semibold text-accent" onClick={() => message.clientId && retrySend(message.conversationId, message.clientId)}>Retry</button>
            <button type="button" className="font-semibold text-text-1" onClick={() => message.clientId && discardFailed(message.conversationId, message.clientId)}>Discard</button>
          </div>
        )}
      </div>

      {menuOpen && createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 sm:items-center" onClick={() => setMenuOpen(false)}>
          <div role="dialog" aria-label="Message actions" onClick={(e) => e.stopPropagation()} className="sheet max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border border-border bg-surface px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 shadow-2xl sm:w-[380px] sm:rounded-3xl">
            <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />
            <div className="grid grid-cols-3 gap-2">
              {REACTIONS.map((r) => {
                const Icon = REACTION_ICON[r.type]
                return (
                  <button key={r.type} type="button" aria-pressed={myReaction === r.type} onClick={act(() => void toggleMessageReaction(message.id, ownerEmail, r.type))}
                    className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[11px] font-semibold ${myReaction === r.type ? 'bg-accent-soft text-accent' : 'bg-surface-sunken text-text-0'}`}>
                    <Icon size={24} />{r.label}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 divide-y divide-border">
              {actions.map((a) => <button key={a.label} type="button" onClick={a.run} className="flex min-h-[48px] w-full items-center gap-4 text-start text-[15px] font-medium text-text-0">{a.icon}{a.label}</button>)}
            </div>
          </div>
        </div>, document.body)}
    </div>
  )
}
