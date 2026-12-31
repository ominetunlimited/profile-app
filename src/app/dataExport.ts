/**
 * §50.3 data export. Every query runs as the signed-in person, so row-level security applies on top of the
 * owner filters here: the file can never contain more than the person could already see.
 */
import lists from './dataExportTables.json'
import { supabase } from './supabaseClient'

const PAGE = 1000
type Row = Record<string, unknown>

async function readAll(table: string, filter: string): Promise<Row[]> {
  const rows: Row[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').or(filter).range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as Row[]))
    if (data.length < PAGE) return rows
  }
}

/** PostgREST needs the value quoted, or a dot or comma in an email would break the filter. */
const is = (column: string, value: string) => `${column}.eq."${value.replace(/["\\]/g, '\\$&')}"`

export async function collectMyData(email: string) {
  const { data: session } = await supabase.auth.getUser()
  const userId = session.user?.id
  if (!userId) throw new Error('Please sign in again to export your data.')

  const tables: Record<string, Row[]> = {}
  const couldNotExport: string[] = []
  const queries: [string, string][] = [
    ...Object.entries(lists.byEmail).map(([t, cols]): [string, string] => [t, cols.map((c) => is(c, email)).join(',')]),
    ...Object.entries(lists.byUserId).map(([t, col]): [string, string] => [t, is(col, userId)]),
  ]
  // A few at a time, so a large export does not open dozens of requests at once.
  for (let i = 0; i < queries.length; i += 6) {
    await Promise.all(
      queries.slice(i, i + 6).map(async ([table, filter]) => {
        try {
          tables[table] = await readAll(table, filter)
        } catch {
          couldNotExport.push(table)
        }
      }),
    )
  }

  try {
    const { data: rooms, error } = await supabase.rpc('my_interview_rooms')
    if (error) throw error
    tables.interview_rooms = rooms as Row[]
    const mine: Row[] = []
    for (const room of rooms as { id: string }[]) {
      const feed = await supabase.rpc('interview_feed', { rid: room.id })
      if (feed.error) throw feed.error
      mine.push(...(feed.data as (Row & { mine: boolean })[]).filter((m) => m.mine))
    }
    tables.interview_messages_you_sent = mine
  } catch {
    couldNotExport.push('interview_rooms')
  }

  return {
    exportedAt: new Date().toISOString(),
    account: email,
    notIncluded: 'Uploaded files themselves are not in this file; media_assets lists them. Messages written by other people are theirs and are left out.',
    couldNotExport: couldNotExport.sort(),
    data: tables,
  }
}
