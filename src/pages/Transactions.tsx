import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type TxnType } from '../db'
import { useT, type Key } from '../i18n'
import { fmtDate, money } from '../lib'
import { Badge, Card, Chips, Empty, PageHead, SearchBox, type Tone } from '../ui'

const TONE: Record<TxnType, Tone> = { sale: 'blue', purchase: 'slate', payment_in: 'green', payment_out: 'red', expense: 'amber' }

export default function Transactions() {
  const t = useT()
  const [f, setF] = useState<'all' | TxnType>('all')
  const [q, setQ] = useState('')
  const txns = useLiveQuery(() => db.txns.orderBy('date').reverse().toArray()) ?? []
  const s = q.trim().toLowerCase()
  const list = txns
    .filter(x => (f === 'all' || x.type === f) && (!s || (x.partyName ?? '').toLowerCase().includes(s) || x.no.toLowerCase().includes(s)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)

  return (
    <div>
      <PageHead title={t('transactions')} sub={t('txnSub')} />
      <div className="mb-4 space-y-3">
        <SearchBox value={q} onChange={setQ} placeholder={t('searchTxn')} />
        <Chips value={f} onChange={setF} options={[
          { value: 'all', label: t('all') },
          ...(['sale', 'purchase', 'payment_in', 'payment_out', 'expense'] as TxnType[]).map(v => ({ value: v, label: t(v) })),
        ]} />
      </div>
      <Card>
        {list.length === 0 ? <Empty text={t('noTxnsYet')} /> : (
          <div className="divide-y divide-slate-100">
            {list.map(x => (
              <Link key={x.id} to={`/txn/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{x.partyName ?? t(('cat_' + (x.category ?? 'other')) as Key)}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <Badge tone={TONE[x.type]}>{t(x.type)}</Badge><span>{x.no}</span><span>{fmtDate(x.date)}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="num font-bold">{money(x.total)}</div>
                  {(x.type === 'sale' || x.type === 'purchase') && x.total - x.paid > 0 && <div className="num text-xs text-amber-600">{t('thisBillDue')}: {money(x.total - x.paid)}</div>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
