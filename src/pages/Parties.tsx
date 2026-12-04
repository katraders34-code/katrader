import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Plus } from 'lucide-react'
import { db } from '../db'
import { PartyForm } from '../forms'
import { useT } from '../i18n'
import { money } from '../lib'
import { Badge, Btn, Card, Chips, Empty, inputCls, PageHead, SearchBox } from '../ui'

type F = 'all' | 'receive' | 'pay' | 'customer' | 'supplier'

export default function Parties() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const f = (params.get('f') as F) || 'all'
  const [q, setQ] = useState('')
  const [area, setArea] = useState('')
  const [add, setAdd] = useState(false)
  const parties = useLiveQuery(() => db.parties.toArray()) ?? []

  const areas = useMemo(() => [...new Set(parties.map(p => p.area).filter(Boolean))].sort(), [parties])
  const test: Record<F, (p: (typeof parties)[number]) => boolean> = {
    all: () => true, receive: p => p.balance > 0, pay: p => p.balance < 0,
    customer: p => p.type === 'customer', supplier: p => p.type === 'supplier',
  }
  const list = parties
    .filter(test[f])
    .filter(p => (!area || p.area === area) && p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance) || a.name.localeCompare(b.name))
  const sum = list.reduce((s, p) => s + p.balance, 0)

  return (
    <div>
      <PageHead title={t('parties')} sub={`${parties.length} ${t('parties')}`}>
        <Btn onClick={() => setAdd(true)}><Plus className="size-4" />{t('addParty')}</Btn>
      </PageHead>

      <div className="mb-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <SearchBox value={q} onChange={setQ} placeholder={t('searchParty')} />
          <select className={inputCls} value={area} onChange={e => setArea(e.target.value)} aria-label={t('area')}>
            <option value="">{t('allAreas')}</option>
            {areas.map(a => <option key={a}>{a}</option>)}
          </select>
        </div>
        <Chips<F> value={f} onChange={v => setParams(v === 'all' ? {} : { f: v }, { replace: true })} options={[
          { value: 'all', label: t('all'), count: parties.length },
          { value: 'receive', label: t('toReceive'), count: parties.filter(test.receive).length },
          { value: 'pay', label: t('toPay'), count: parties.filter(test.pay).length },
          { value: 'customer', label: t('customers'), count: parties.filter(test.customer).length },
          { value: 'supplier', label: t('suppliers'), count: parties.filter(test.supplier).length },
        ]} />
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-sm">
          <span className="text-slate-500">{list.length} {t('parties')}</span>
          <span className={`num font-bold ${sum > 0 ? 'text-emerald-600' : sum < 0 ? 'text-rose-600' : ''}`}>{t('net')}: {money(sum)}</span>
        </div>
        {list.length === 0 ? <Empty text={t('nothingHere')} /> : (
          <div className="divide-y divide-slate-100">
            {list.map(p => (
              <Link key={p.id} to={`/parties/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold uppercase ${p.type === 'supplier' ? 'bg-violet-50 text-violet-600' : 'bg-brand-50 text-brand-600'}`}>{p.name.slice(0, 2)}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{p.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <Badge tone={p.type === 'supplier' ? 'blue' : 'slate'}>{t(p.type)}</Badge>
                    {p.area && <span>{p.area}</span>}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`num text-sm font-extrabold ${p.balance > 0 ? 'text-emerald-600' : p.balance < 0 ? 'text-rose-600' : 'text-slate-400'}`}>{money(Math.abs(p.balance))}</div>
                  {p.balance !== 0 && <div className="text-[11px] font-medium text-slate-500">{p.balance > 0 ? t('toReceive') : t('toPay')}</div>}
                </div>
                <ChevronRight className="size-4 shrink-0 text-slate-300" />
              </Link>
            ))}
          </div>
        )}
      </Card>
      {add && <PartyForm onClose={() => setAdd(false)} />}
    </div>
  )
}
