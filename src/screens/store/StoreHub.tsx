import { useMemo, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { Button } from '@/shared/ui/Button'
import { Field, SelectInput, TextInput } from '@/shared/ui/Field'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { IconBadgeCheck, IconChevronRight, IconClose, IconMessage, IconPlus, IconSearch, IconTag } from '@/shared/ui/icons'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { getCommerceSettings, useCommerceVersion } from '@/app/commerceStore'
import { createStoreItem, listAllPublishedItems, listItemsForOwner, publishStoreItem, unpublishStoreItem, type StoreItem, type StoreItemType, useStoreItemsVersion } from '@/app/storeItemStore'
import { findAccountByEmail } from '@/app/demoAccountStore'
import { resizeImage } from '@/app/mediaStore'
import { listActiveCampaignsForPlacement, useCampaignsCacheVersion } from '@/app/adStore'
import { SponsoredCard } from '@/shared/ui/SponsoredCard'

const CATEGORIES = ['Design', 'Development', 'Writing', 'Marketing', 'Education', 'Consulting', 'Photography', 'Video', 'Other']
const TYPE_LABEL: Record<StoreItemType, string> = { digital_product: 'Digital product', service: 'Service' }

/**
 * §4.1/§4.2 Store Hub. Market is always visible; My Store reflects §38.6a's two
 * separate switches (store listing, then payments). Real item creation, publish
 * and unpublish via storeItemStore; Market discovery runs over every published item.
 */
export function StoreHub() {
  useCommerceVersion()
  useStoreItemsVersion()
  const { account } = useAccount()
  const owner = ownerKey(account)
  const [tab, setTab] = useState<'market' | 'mine'>('market')

  return (
    <AppShell>
      <div className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6 lg:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Store</div>
            <h1 className="text-2xl font-extrabold tracking-tight text-text-0 sm:text-[28px]">{tab === 'market' ? 'Market' : 'My store'}</h1>
            <p className="mt-1 max-w-xl text-sm text-text-1">{tab === 'market' ? 'Digital products and services from verified professionals on PROFILE.' : 'List what you offer. Published items also appear in your Portfolio.'}</p>
          </div>
          <div role="tablist" aria-label="Store" className="inline-flex rounded-xl border border-border bg-surface p-1">
            {([['market', 'Market'], ['mine', 'My store']] as const).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-1.5 text-[13px] font-semibold transition-colors ${tab === k ? 'bg-accent-solid text-white shadow-sm' : 'text-text-1 hover:text-text-0'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {tab === 'market' ? <Market onSell={() => setTab('mine')} /> : <MyStore owner={owner} />}
      </div>
    </AppShell>
  )
}

/* ───────────────────────────── Market ───────────────────────────── */

function Market({ onSell }: { onSell: () => void }) {
  const { account } = useAccount()
  const owner = ownerKey(account)
  useCampaignsCacheVersion()
  const sponsored = listActiveCampaignsForPlacement('market_hub')[0]
  const all = listAllPublishedItems()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const [type, setType] = useState<'all' | StoreItemType>('all')
  const [open, setOpen] = useState<StoreItem | null>(null)

  const categories = useMemo(() => ['All', ...CATEGORIES.filter((c) => all.some((i) => i.category === c))], [all])
  const shown = all.filter((i) => (cat === 'All' || i.category === cat) && (type === 'all' || i.type === type) && (!q.trim() || `${i.title} ${i.shortDescription}`.toLowerCase().includes(q.trim().toLowerCase())))

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-text-2"><IconSearch size={16} /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products and services…" aria-label="Search the market" className="min-h-[44px] w-full rounded-xl border border-border bg-surface ps-10 pe-3 text-sm outline-none focus-visible:border-accent" />
        </div>
        <div role="radiogroup" aria-label="Type" className="inline-flex rounded-xl border border-border bg-surface p-1">
          {([['all', 'All'], ['digital_product', 'Digital'], ['service', 'Services']] as const).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={type === k} onClick={() => setType(k)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${type === k ? 'bg-accent-soft text-accent' : 'text-text-1'}`}>{label}</button>
          ))}
        </div>
      </div>

      {categories.length > 1 && (
        <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
          {categories.map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`flex-none rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${cat === c ? 'border-accent bg-accent-solid text-white' : 'border-border bg-surface text-text-1 hover:text-text-0'}`}>{c}</button>
          ))}
        </div>
      )}

      {sponsored && <div className="mb-5"><SponsoredCard campaign={sponsored} viewerAccount={account} viewerEmail={owner} /></div>}

      {all.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-strong bg-surface p-12 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"><IconTag size={22} /></span>
          <p className="text-sm font-bold text-text-0">The market is open, and waiting for its first listing</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-text-1">Items appear here the moment a seller publishes them. Have something to offer?</p>
          <button onClick={onSell} className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-accent-solid px-4 text-[13px] font-semibold text-white">Set up my store <IconChevronRight size={14} /></button>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-text-1">No listings match your search.</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((item) => <ItemCard key={item.id} item={item} onOpen={() => setOpen(item)} />)}
        </div>
      )}
      {open && <ItemDetail item={open} viewerEmail={owner} onClose={() => setOpen(null)} />}
    </>
  )
}

function Cover({ item, className, quiet = false }: { item: StoreItem; className: string; quiet?: boolean }) {
  return item.coverImageDataUrl ? (
    <img src={item.coverImageDataUrl} alt="" loading="lazy" className={`${className} object-cover`} />
  ) : (
    <div className={`${className} flex items-end bg-gradient-to-br from-[#1565D8] to-[#0A2E8A] p-4`}>
      {!quiet && <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">{item.category}</span>}
    </div>
  )
}

function sellerOf(item: StoreItem) {
  const o = findAccountByEmail(item.ownerEmail)
  return { name: o?.legalName ?? 'PROFILE member', username: o && 'username' in o ? o.username : undefined }
}

function ItemCard({ item, onOpen }: { item: StoreItem; onOpen: () => void }) {
  const s = sellerOf(item)
  return (
    <button onClick={onOpen} className="group overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative">
        <Cover item={item} className="aspect-[16/10] w-full" />
        <span className="absolute start-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">{TYPE_LABEL[item.type]}</span>
      </div>
      <div className="p-4">
        <h3 className="line-clamp-1 text-[15px] font-bold text-text-0">{item.title}</h3>
        <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13px] leading-relaxed text-text-1">{item.shortDescription}</p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
          <span className="flex min-w-0 items-center gap-2">
            <UserAvatar ownerEmail={item.ownerEmail} name={s.name} size={24} />
            <span className="truncate text-xs font-medium text-text-1">{s.name}</span>
          </span>
          <span className="flex-none rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent">{item.priceLabel}</span>
        </div>
      </div>
    </button>
  )
}

function ItemDetail({ item, viewerEmail, onClose }: { item: StoreItem; viewerEmail: string; onClose: () => void }) {
  const s = sellerOf(item)
  const mine = item.ownerEmail === viewerEmail
  return (
    <div role="dialog" aria-modal="true" aria-label={item.title} onClick={onClose} className="fixed inset-0 z-[300] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div onClick={(e) => e.stopPropagation()} className="max-h-[92dvh] w-full max-w-[720px] overflow-y-auto rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl">
        <div className="relative">
          <Cover item={item} className="aspect-[16/8] w-full" />
          <button onClick={onClose} aria-label="Close" className="absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"><IconClose size={16} /></button>
        </div>
        <div className="p-5 sm:p-7">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent">{TYPE_LABEL[item.type]}</span>
            <span className="text-xs text-text-2">{item.category}</span>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-xl font-extrabold tracking-tight text-text-0">{item.title}</h2>
            <span className="rounded-xl bg-accent-soft px-3.5 py-1.5 text-base font-extrabold text-accent">{item.priceLabel}</span>
          </div>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-1">{item.fullDescription || item.shortDescription}</p>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface-sunken p-3.5">
            <span className="flex items-center gap-3">
              <UserAvatar ownerEmail={item.ownerEmail} name={s.name} size={40} />
              <span>
                <span className="flex items-center gap-1 text-sm font-bold text-text-0">{s.name}<IconBadgeCheck size={14} className="text-trust" /></span>
                {s.username && <Link to={`/profile/${s.username}`} className="text-xs font-semibold text-accent">View profile and evidence</Link>}
              </span>
            </span>
            {!mine && (
              <Link to={`/messages?with=${encodeURIComponent(item.ownerEmail)}`} className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent-solid px-4 text-[13px] font-semibold text-white no-underline">
                <IconMessage size={16} /> Message seller
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────────── My store ───────────────────────────── */

function MyStore({ owner }: { owner: string }) {
  const { storeActivated, sellingActivated } = getCommerceSettings(owner)
  const items = listItemsForOwner(owner)
  const [creating, setCreating] = useState(false)
  const published = items.filter((i) => i.status === 'published').length

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <StatusCard title="Store listing" on={storeActivated} onText="Active. You can list items." offText="Off. Turn it on to list products and services." />
        <StatusCard title="Accept payments" on={sellingActivated} onText="Active. Checkout and escrow are enabled." offText={storeActivated ? 'Off. Items show a price for information only.' : 'Needs the store listing first.'} />
      </div>

      {!storeActivated ? (
        <div className="rounded-3xl border border-border bg-surface p-8 text-center">
          <p className="text-base font-bold text-text-0">Your store isn't switched on yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-1">Switching it on only creates your public listing page. Taking payments is a separate, later step, and PROFILE never charges anything until you turn that on and accept the terms.</p>
          <Link to="/settings?tab=commerce" className="mt-5 inline-flex min-h-[42px] items-center rounded-xl bg-accent-solid px-5 text-[13px] font-semibold text-white no-underline">Open Commerce &amp; Selling settings</Link>
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 gap-3">
            {[['Items', items.length], ['Published', published], ['Drafts', items.length - published]].map(([l, n]) => (
              <div key={l as string} className="rounded-2xl border border-border bg-surface p-4">
                <div className="text-2xl font-extrabold text-text-0">{n}</div>
                <div className="text-xs font-medium text-text-1">{l}</div>
              </div>
            ))}
          </div>

          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-text-0">Your items</h2>
            <Button onClick={() => setCreating(true)}><span className="inline-flex items-center gap-1.5"><IconPlus size={15} /> New item</span></Button>
          </div>

          {items.length === 0 ? (
            <button onClick={() => setCreating(true)} className="w-full rounded-3xl border-2 border-dashed border-border-strong bg-surface p-10 text-center transition-colors hover:border-accent">
              <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent"><IconPlus size={20} /></span>
              <span className="block text-sm font-bold text-text-0">Create your first item</span>
              <span className="mx-auto mt-1 block max-w-xs text-xs text-text-1">A digital product or a service. Publish it when you're ready.</span>
            </button>
          ) : (
            <div className="flex flex-col gap-3">
              {items.map((item) => (
                <div key={item.id} className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-3 shadow-sm">
                  <Cover item={item} quiet className="h-16 w-24 flex-none rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-text-0">{item.title}</div>
                    <div className="mt-0.5 truncate text-xs text-text-1">{TYPE_LABEL[item.type]} · {item.category} · {item.priceLabel}</div>
                    <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${item.status === 'published' ? 'bg-success-soft text-success' : 'bg-surface-sunken text-text-2'}`}>{item.status === 'published' ? 'Live in Market' : 'Draft'}</span>
                  </div>
                  <button onClick={() => (item.status === 'published' ? unpublishStoreItem(item.id) : publishStoreItem(item.id))} className={`flex-none rounded-xl px-4 py-2 text-xs font-semibold ${item.status === 'published' ? 'border border-border-strong text-text-1 hover:bg-surface-sunken' : 'bg-accent-solid text-white'}`}>
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {creating && <CreatePanel owner={owner} onClose={() => setCreating(false)} />}
    </>
  )
}

function StatusCard({ title, on, onText, offText }: { title: string; on: boolean; onText: string; offText: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-4">
      <span className={`mt-0.5 h-2.5 w-2.5 flex-none rounded-full ${on ? 'bg-success' : 'bg-border-strong'}`} aria-hidden="true" />
      <div>
        <div className="text-sm font-bold text-text-0">{title}</div>
        <div className="mt-0.5 text-xs text-text-1">{on ? onText : offText}</div>
      </div>
    </div>
  )
}

/** Slide-over create form with a live preview of the Market card. */
function CreatePanel({ owner, onClose }: { owner: string; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [shortDescription, setShortDescription] = useState('')
  const [fullDescription, setFullDescription] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [type, setType] = useState<StoreItemType>('digital_product')
  const [priceLabel, setPriceLabel] = useState('')
  const [coverImageDataUrl, setCoverImageDataUrl] = useState<string | undefined>()

  async function handleCover(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try { setCoverImageDataUrl(await resizeImage(file, 800)) } catch { /* cover is optional */ }
  }
  const preview: StoreItem = { id: 'preview', ownerEmail: owner, title: title || 'Your item title', shortDescription: shortDescription || 'A one-line description buyers see in the Market.', fullDescription, category, type, priceLabel: priceLabel || 'Contact for pricing', coverImageDataUrl, status: 'draft', createdAt: '' }

  return (
    <div role="dialog" aria-modal="true" aria-label="New store item" className="fixed inset-0 z-[300] flex justify-end bg-black/60" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-[560px] flex-col bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-base font-extrabold text-text-0">New item</h2>
          <button onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-text-1 hover:bg-surface-sunken"><IconClose size={16} /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-text-2">Preview</div>
            <div className="pointer-events-none max-w-[300px]"><ItemCard item={preview} onOpen={() => {}} /></div>
          </div>
          <Field label="Title"><TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Brand Identity Design Package" /></Field>
          <Field label="Short description"><TextInput value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} placeholder="One line for the Market card" /></Field>
          <Field label="Full description">
            <textarea value={fullDescription} onChange={(e) => setFullDescription(e.target.value)} rows={4} className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-0 outline-none focus-visible:border-accent" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type"><SelectInput value={type} onChange={(e) => setType(e.target.value as StoreItemType)}><option value="digital_product">Digital product</option><option value="service">Service</option></SelectInput></Field>
            <Field label="Category"><SelectInput value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c): ReactNode => <option key={c}>{c}</option>)}</SelectInput></Field>
          </div>
          <Field label="Price" hint="Shown for information. Online payment is a separate switch."><TextInput value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} placeholder="e.g. $49 or Contact for quote" /></Field>
          <Field label="Cover image (optional)"><input type="file" accept="image/*" onChange={handleCover} className="text-sm text-text-1" /></Field>
        </div>
        <div className="flex gap-2 border-t border-border p-4">
          <Button disabled={!title.trim() || !shortDescription.trim()} onClick={() => { createStoreItem({ ownerEmail: owner, title, shortDescription, fullDescription, category, type, priceLabel: priceLabel || 'Contact for pricing', coverImageDataUrl }); onClose() }}>Save as draft</Button>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
