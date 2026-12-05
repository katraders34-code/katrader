import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Download, Printer, X } from 'lucide-react'
import { db } from '../db'
import { useT } from '../i18n'
import { BUSINESS, fmtDate, num, today } from '../lib'
import { REPORTS, type Cell } from '../reports'
import { Btn, Card, Empty, inputCls, Picker } from '../ui'

type Preset = 'today' | 'month' | 'last' | 'all' | 'custom'

function range(p: Preset, now: string): [string, string] {
  if (p === 'today') return [now, now]
  if (p === 'last') {
    const d = new Date(now.slice(0, 8) + '01T00:00:00'); d.setDate(0)
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    return [ym + '-01', `${ym}-${String(d.getDate()).padStart(2, '0')}`]
  }
  return [now.slice(0, 8) + '01', now]
}

const show = (c: Cell) => (typeof c === 'number' ? num(c) : c)

/** key={id}: har report apni tareekh aur chuni hui party ke sath naye siray se khulti hai */
export default function ReportView() {
  const { id = '' } = useParams()
  return <View key={id} id={id} />
}

function View({ id }: { id: string }) {
  const t = useT()
  const def = REPORTS.find(r => r.id === id)
  const now = today()
  const noDates = def?.preset === 'none'
  const [preset, setPreset] = useState<Preset>(def?.preset === 'today' ? 'today' : def?.preset === 'all' ? 'all' : 'month')
  const [[from, to], setRange] = useState(() => range(def?.preset === 'today' ? 'today' : 'month', now))
  const [partyId, setPartyId] = useState('')
  const [itemId, setItemId] = useState('')
  const [accountId, setAccountId] = useState('')

  const data = useLiveQuery(async () => ({
    all: (await db.txns.toArray()).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt),
    items: await db.items.toArray(),
    parties: (await db.parties.toArray()).sort((a, b) => a.name.localeCompare(b.name)),
    accounts: await db.accounts.toArray(),
  }))

  const accId = accountId || data?.accounts[0]?.id || ''
  const missing = def?.needs === 'party' ? !partyId : def?.needs === 'item' ? !itemId : false
  const result = useMemo(() => {
    if (!def || !data || missing) return null
    const everything = noDates || preset === 'all'
    return def.run({
      t, ...data, partyId, itemId, accountId: accId,
      from: everything ? '' : from,
      txns: everything ? data.all : data.all.filter(x => x.date >= from && x.date <= to),
    })
  }, [def, data, missing, noDates, preset, from, to, partyId, itemId, accId, t])

  if (!def) return <Empty text={t('notFound')} />
  const party = data?.parties.find(p => p.id === partyId)
  const item = data?.items.find(i => i.id === itemId)
  const period = noDates ? `${t('asOfToday')}: ${fmtDate(now)}` : preset === 'all' ? t('allTime') : `${fmtDate(from)} → ${fmtDate(to)}`

  const pick = (p: Preset) => { setPreset(p); if (p !== 'all' && p !== 'custom') setRange(range(p, now)) }
  const download = () => {
    if (!result) return
    const esc = (c: Cell) => `"${String(c).replace(/"/g, '""')}"`
    const lines = [result.head, ...result.rows, ...(result.foot ? [result.foot] : [])].map(r => r.map(esc).join(','))
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `${t(def.title)} ${now}.csv`; a.click()
    URL.revokeObjectURL(url)
  }
  const chosen = (name: string, clear: () => void) => (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-bold">
      <span className="truncate">{name}</span>
      <button type="button" aria-label={t('change')} onClick={clear} className="rounded-full p-1 text-slate-500 hover:bg-white"><X className="size-4" /></button>
    </div>
  )

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/reports" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600"><ArrowLeft className="size-4" />{t('reports')}</Link>
        <div className="flex gap-2">
          <Btn variant="ghost" disabled={!result} onClick={download}><Download className="size-4" />{t('exportExcel')}</Btn>
          <Btn variant="ghost" onClick={() => window.print()}><Printer className="size-4" />{t('print')}</Btn>
        </div>
      </div>

      <div className="mb-4">
        <div className="hidden text-lg font-black text-brand-700 print:block">{BUSINESS.name}</div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t(def.title)}</h1>
        <p className="text-sm text-slate-500">{[party?.name, item?.name, def.needs === 'account' ? data?.accounts.find(a => a.id === accId)?.name : '', period].filter(Boolean).join(' · ')}</p>
      </div>

      <div className="no-print mb-4 grid gap-2 sm:flex sm:flex-wrap sm:items-center">
        {def.needs === 'party' && <div className="sm:w-72">{party ? chosen(party.name, () => setPartyId('')) : <Picker options={data?.parties ?? []} onPick={p => setPartyId(p.id)} placeholder={t('searchParty')} />}</div>}
        {def.needs === 'item' && <div className="sm:w-72">{item ? chosen(item.name, () => setItemId('')) : <Picker options={data?.items ?? []} onPick={i => setItemId(i.id)} placeholder={t('searchItem')} />}</div>}
        {def.needs === 'account' && (
          <div className="sm:w-52">
            <select className={inputCls} value={accId} onChange={e => setAccountId(e.target.value)} aria-label={t('account')}>
              {data?.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        )}
        {!noDates && (
          <>
            <div className="sm:w-40">
              <select className={inputCls} value={preset} onChange={e => pick(e.target.value as Preset)} aria-label={t('period')}>
                <option value="today">{t('today')}</option><option value="month">{t('thisMonth')}</option><option value="last">{t('lastMonth')}</option>
                <option value="all">{t('allTime')}</option><option value="custom">{t('customRange')}</option>
              </select>
            </div>
            {preset !== 'all' && (
              <div className="flex items-center gap-2">
                <input className={inputCls} type="date" value={from} aria-label={t('from')} onChange={e => { setRange([e.target.value, to]); setPreset('custom') }} />
                <span className="text-slate-400">→</span>
                <input className={inputCls} type="date" value={to} aria-label={t('to')} onChange={e => { setRange([from, e.target.value]); setPreset('custom') }} />
              </div>
            )}
          </>
        )}
      </div>

      <Card className="overflow-hidden">
        {missing ? <Empty text={t(def.needs === 'party' ? 'choosePartyHint' : 'chooseItemHint')} />
          : !result || result.rows.length === 0 ? <Empty text={t('nothingHere')} /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    {result.head.map((h, i) => <th key={i} className={`whitespace-nowrap px-3 py-2.5 font-semibold first:pl-4 last:pr-4 ${typeof result.rows[result.rows.length - 1][i] === 'number' ? 'text-right' : 'text-left'}`}>{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.rows.map((r, j) => (
                    <tr key={j} className={r.slice(1).every(c => c === '') ? 'bg-slate-50/70 font-bold' : ''}>
                      {r.map((c, i) => <td key={i} className={`num px-3 py-2.5 first:pl-4 last:pr-4 ${typeof c === 'number' ? 'whitespace-nowrap text-right' : ''} ${i === 0 ? 'font-medium' : ''} ${i < 2 && r.length > 3 ? 'whitespace-nowrap' : ''}`}>{show(c)}</td>)}
                    </tr>
                  ))}
                </tbody>
                {result.foot && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-extrabold">
                      {result.foot.map((c, i) => <td key={i} className={`num px-3 py-2.5 first:pl-4 last:pr-4 ${typeof c === 'number' ? 'whitespace-nowrap text-right' : ''}`}>{show(c)}</td>)}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
      </Card>
    </div>
  )
}
