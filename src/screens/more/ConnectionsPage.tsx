import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { IconMessage, IconSearch } from '@/shared/ui/icons'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { acceptConnectionRequest, connectionsInCommon, listConnectionRecordsFor, onConnectionsChange, removeConnection, sendConnectionRequest, type ConnectionRecord } from '@/app/connectionStore'
import { mutualLabel, suggestPeopleFor } from '@/app/connectionSuggestions'
import { findAccountByEmail, useAccountsCacheVersion } from '@/app/demoAccountStore'

type Tab = 'network' | 'requests' | 'discover'

/**
 * §10.1 Connections: a Trust Graph, not a follower count. Every card is a real
 * request or acceptance this account is party to; suggestions come from mutual
 * connections and city, never popularity (§17.1).
 */
export function ConnectionsPage() {
  const { account } = useAccount()
  const owner = ownerKey(account)
  useAccountsCacheVersion()
  const [records, setRecords] = useState(() => listConnectionRecordsFor(owner))
  const [tab, setTab] = useState<Tab>('network')
  const [q, setQ] = useState('')

  const refresh = () => setRecords(listConnectionRecordsFor(owner))
  // Connections load async and receive Realtime pushes (e.g. an acceptance from another device).
  useEffect(() => onConnectionsChange(refresh), [owner]) // eslint-disable-line react-hooks/exhaustive-deps

  const me = owner.toLowerCase()
  const accepted = records.filter((r) => r.status === 'accepted')
  const received = records.filter((r) => r.status === 'pending' && r.recipientEmail.toLowerCase() === me)
  const sent = records.filter((r) => r.status === 'pending' && r.requesterEmail.toLowerCase() === me)
  const other = (r: ConnectionRecord) => (r.requesterEmail.toLowerCase() === me ? r.recipientEmail : r.requesterEmail)
  const suggestions = suggestPeopleFor(owner)

  const match = (email: string) => {
    if (!q.trim()) return true
    const p = findAccountByEmail(email)
    return `${p?.legalName ?? email} ${p && 'headline' in p ? p.headline ?? '' : ''}`.toLowerCase().includes(q.trim().toLowerCase())
  }
  const shown = accepted.filter((r) => match(other(r)))

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'network', label: 'My network', count: accepted.length },
    { key: 'requests', label: 'Requests', count: received.length + sent.length },
    { key: 'discover', label: 'People you may know', count: suggestions.length },
  ]

  return (
    <AppShell>
      <div className="mx-auto max-w-[1100px] px-4 pb-16 pt-6 sm:px-6 lg:pt-8">
        <header className="mb-6">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Connections</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-0 sm:text-[28px]">Your professional network</h1>
          <p className="mt-1 max-w-xl text-sm text-text-1">People you have worked with and trust. To find someone new, use Search in the header and Connect from their profile.</p>
        </header>

        <div role="tablist" aria-label="Connections" className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`-mb-px flex flex-none items-center gap-2 border-b-2 px-3 pb-3 pt-1 text-sm font-semibold transition-colors ${tab === t.key ? 'border-accent text-accent' : 'border-transparent text-text-1 hover:text-text-0'}`}>
              {t.key === 'discover' ? (<><span className="sm:hidden">Suggested</span><span className="hidden sm:inline">{t.label}</span></>) : t.label}
              {t.count ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${t.key === 'requests' && received.length ? 'bg-accent-solid text-white' : 'bg-surface-sunken text-text-1'}`}>{t.count}</span> : null}
            </button>
          ))}
        </div>

        {tab === 'network' && (
          <>
            {accepted.length > 0 && (
              <div className="relative mb-5 max-w-sm">
                <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-text-2"><IconSearch size={15} /></span>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your connections…" aria-label="Search your connections" className="min-h-[42px] w-full rounded-xl border border-border bg-surface ps-10 pe-3 text-sm outline-none focus-visible:border-accent" />
              </div>
            )}
            {accepted.length === 0 ? (
              <Empty title="No connections yet" body="Connections here are real: people who accepted you, or whom you accepted. Check “People you may know”, or search for someone in your field." action={<button onClick={() => setTab('discover')} className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-accent-solid px-4 text-[13px] font-semibold text-white">See suggestions</button>} />
            ) : shown.length === 0 ? (
              <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-text-1">No one in your network matches that search.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((r) => (
                  <PersonCard key={r.id} email={other(r)} viewer={owner}>
                    <Link to={`/messages?with=${encodeURIComponent(other(r))}`} className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent-solid px-3 text-[13px] font-semibold text-white no-underline"><IconMessage size={15} /> Message</Link>
                    <button onClick={async () => { if (window.confirm('Remove this connection?')) { await removeConnection(owner, other(r)); refresh() } }} className="min-h-[38px] rounded-xl border border-border px-3 text-[13px] font-semibold text-text-1 hover:bg-surface-sunken">Remove</button>
                  </PersonCard>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'requests' && (
          <div className="space-y-8">
            <section aria-labelledby="in-h">
              <h2 id="in-h" className="mb-3 text-sm font-bold text-text-0">Waiting for you ({received.length})</h2>
              {received.length === 0 ? <Empty title="No requests waiting" body="When someone asks to connect, it shows up here." /> : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {received.map((r) => (
                    <PersonCard key={r.id} email={other(r)} viewer={owner}>
                      <button onClick={async () => { await acceptConnectionRequest(owner, other(r)); refresh() }} className="min-h-[38px] flex-1 rounded-xl bg-accent-solid px-3 text-[13px] font-semibold text-white">Accept</button>
                      <button onClick={async () => { await removeConnection(owner, other(r)); refresh() }} className="min-h-[38px] flex-1 rounded-xl border border-border px-3 text-[13px] font-semibold text-text-1 hover:bg-surface-sunken">Decline</button>
                    </PersonCard>
                  ))}
                </div>
              )}
            </section>
            {sent.length > 0 && (
              <section aria-labelledby="out-h">
                <h2 id="out-h" className="mb-3 text-sm font-bold text-text-0">Sent, awaiting a reply ({sent.length})</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {sent.map((r) => (
                    <PersonCard key={r.id} email={other(r)} viewer={owner}>
                      <span className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-xl bg-surface-sunken text-[13px] font-semibold text-text-1">Request sent</span>
                      <button onClick={async () => { await removeConnection(owner, other(r)); refresh() }} className="min-h-[38px] rounded-xl border border-border px-3 text-[13px] font-semibold text-text-1 hover:bg-surface-sunken">Withdraw</button>
                    </PersonCard>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === 'discover' && (
          suggestions.length === 0 ? (
            <Empty title="No suggestions yet" body="Suggestions come from mutual connections and your city. They appear as your network and profile grow." />
          ) : (
            <>
              <p className="mb-4 text-xs text-text-1">Suggested from mutual connections and your city. Never from popularity.</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {suggestions.map((p) => (
                  <PersonCard key={p.email} email={p.email} viewer={owner} note={p.mutualEmails.length ? mutualLabel(p.mutualNames) : `Also in ${p.sameCity}`}>
                    <button onClick={async () => { await sendConnectionRequest(owner, p.email); refresh() }} className="min-h-[38px] flex-1 rounded-xl bg-accent-solid px-3 text-[13px] font-semibold text-white">Connect</button>
                  </PersonCard>
                ))}
              </div>
            </>
          )
        )}
      </div>
    </AppShell>
  )
}

function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-border-strong bg-surface p-10 text-center">
      <p className="text-sm font-bold text-text-0">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-text-1">{body}</p>
      {action}
    </div>
  )
}

/** Profile-style card: cover band, overlapping avatar, name, headline, context line, actions. */
function PersonCard({ email, viewer, note, children }: { email: string; viewer: string; note?: string; children?: ReactNode }) {
  const person = findAccountByEmail(email)
  const username = person && 'username' in person ? person.username : undefined
  const name = person?.legalName ?? email
  const headline = person && 'headline' in person ? person.headline : undefined
  const city = person && 'city' in person ? person.city : undefined
  const mutual = !note ? connectionsInCommon(viewer, email).sharedConnections : []
  const context = note ?? (mutual.length ? `${mutual.length} mutual ${mutual.length === 1 ? 'connection' : 'connections'}` : city ?? '')

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
      <div className="h-16 bg-gradient-to-r from-[#1565D8] to-[#0A2E8A]" aria-hidden="true" />
      <div className="flex flex-1 flex-col px-4 pb-4">
        <div className="-mt-8 mb-2 w-fit rounded-full ring-4 ring-[var(--surface)]">
          <UserAvatar ownerEmail={email} name={name} size={64} />
        </div>
        {username ? (
          <Link to={`/profile/${username}`} className="truncate text-[15px] font-bold text-text-0 no-underline hover:text-accent">{name}</Link>
        ) : (
          <span className="truncate text-[15px] font-bold text-text-0">{name}</span>
        )}
        <p className="mt-0.5 line-clamp-2 min-h-[2.4rem] text-[13px] leading-snug text-text-1">{headline ?? (username ? `@${username}` : '')}</p>
        <p className="mt-1 h-4 truncate text-xs text-text-2">{context}</p>
        <div className="mt-4 flex gap-2">{children}</div>
      </div>
    </article>
  )
}
