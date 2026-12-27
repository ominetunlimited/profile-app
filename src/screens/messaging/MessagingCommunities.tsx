import { Inbox } from './Inbox'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { conversationIdFor, setChatUser, startConversationWith } from '@/app/messageStore'
import { CommunityDirectory } from '@/screens/communities/CommunityDirectory'

const TABS = ['messages', 'communities'] as const

/** §20 Messaging System + §21.2 Communities & Groups — combined per the Handoff's
 * single screen; §10.4 also gives Communities its own top-level route
 * (`/communities`), which lands on this tab directly. */
export function MessagingCommunities({ initialTab }: { initialTab?: (typeof TABS)[number] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(initialTab ?? 'messages')
  const { account } = useAccount()
  const owner = ownerKey(account)
  const [params] = useSearchParams()
  const withEmail = params.get('with')
  const [openConversationId, setOpenConversationId] = useState<string | null>(null)

  useEffect(() => {
    setChatUser(owner)
  }, [owner])

  // `?with=` deep link (from a profile / notification): create the conversation
  // atomically server-side (both participants), then open it.
  useEffect(() => {
    if (!withEmail || !owner) return
    startConversationWith(withEmail)
      .then((id) => setOpenConversationId(id))
      .catch(() => setOpenConversationId(conversationIdFor(owner, withEmail)))
  }, [withEmail, owner])

  return (
    <AppShell>
      <div className={`mx-auto px-4 pb-16 pt-7 sm:px-8 ${tab === 'messages' ? 'max-w-[1400px]' : 'max-w-[1024px]'}`}>
        <h1 className="sr-only">{tab === 'messages' ? 'Messages' : 'Communities'}</h1>
        <div role="tablist" className="mb-5 mt-4 flex gap-5 border-b border-border">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t)
                setOpenConversationId(null)
              }}
              role="tab"
              aria-selected={tab === t}
              className={`-mb-px border-b-2 pb-3 text-[12.5px] capitalize ${tab === t ? 'border-accent font-semibold text-text-0' : 'border-transparent font-normal text-text-1'}`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === 'messages' && <Inbox owner={owner} activeId={openConversationId} onOpen={setOpenConversationId} />}

        {tab === 'communities' && <CommunityDirectory />}
      </div>
    </AppShell>
  )
}
