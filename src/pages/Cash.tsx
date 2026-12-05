import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, Banknote, Scale, Landmark, Pencil, Plus, ScrollText, Smartphone } from 'lucide-react'
import { cashEffect, db, type Account } from '../db'
import { AccountForm, AdjustForm, TransferForm } from '../forms'
import { txnTitle, useT } from '../i18n'
import { fmtDate, money, today } from '../lib'
import { Badge, Btn, Card, Chips, Empty, inputCls, PageHead } from '../ui'

const ICON = { cash: Banknote, bank: Landmark, wallet: Smartphone, cheque: ScrollText }

export default function Cash() {
  const t = useT()
  const accounts = useLiveQuery(() => db.accounts.toArray()) ?? []
  const txns = useLiveQuery(() => db.txns.toArray()) ?? []
  const [sel, setSel] = useState('all')
  const [date, setDate] = useState(today())
  const [modal, setModal] = useState<Account | 'new' | 'transfer' | 'adjust' | null>(null)

  const effect = (x: (typeof txns)[number], id: string) => (id === 'all' ? accounts.reduce((s, a) => s + cashEffect(x, a.id), 0) : cashEffect(x, id))
  const balance = (id: string, upTo?: string) =>
    accounts.filter(a => id === 'all' || a.id === id).reduce((s, a) => s + a.opening, 0) +
    txns.filter(x => !upTo || x.date < upTo).reduce((s, x) => s + effect(x, id), 0)

  // Roz ka cash: chuni hui tareekh ki entries
  const day = txns.filter(x => x.date === date && (sel === 'all' ? x.type !== 'transfer' && x.paid > 0 : cashEffect(x, sel) !== 0)).sort((a, b) => a.updatedAt - b.updatedAt)
  const opening = balance(sel, date)
  const cashIn = day.reduce((s, x) => s + Math.max(effect(x, sel), 0), 0)
  const cashOut = day.reduce((s, x) => s + Math.max(-effect(x, sel), 0), 0)

  return (
    <div>
      <PageHead title={t('cashBank')} sub={`${t('totalMoney')}: ${money(balance('all'))}`}>
        <Btn variant="ghost" onClick={() => setModal('adjust')}><Scale className="size-4" />{t('adjustBalance')}</Btn>
        <Btn variant="ghost" onClick={() => setModal('transfer')}><ArrowLeftRight className="size-4" />{t('transfer')}</Btn>
        <Btn onClick={() => setModal('new')}><Plus className="size-4" />{t('addAccount')}</Btn>
      </PageHead>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {accounts.map(a => {
          const Icon = ICON[a.kind]
          return (
            <Card key={a.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-[18px]" /></span>
                <button type="button" aria-label={t('editAccount')} onClick={() => setModal(a)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><Pencil className="size-3.5" /></button>
              </div>
              <div className="mt-3 truncate text-xs font-semibold text-slate-500">{a.name}</div>
              <div className={`num text-lg font-extrabold tracking-tight sm:text-xl ${balance(a.id) < 0 ? 'text-rose-600' : ''}`}>{money(balance(a.id))}</div>
            </Card>
          )
        })}
      </div>

      <Card>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold">{t('dailyCash')}</h2>
            <div className="w-44"><input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} aria-label={t('date')} /></div>
          </div>
          <Chips value={sel} onChange={setSel} options={[{ value: 'all', label: t('allAccounts') }, ...accounts.map(a => ({ value: a.id, label: a.name }))]} />
        </div>
        <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
          {[
            { l: t('openingBalance'), v: opening, c: '' },
            { l: t('cashIn'), v: cashIn, c: 'text-emerald-600' },
            { l: t('cashOut'), v: cashOut, c: 'text-rose-600' },
            { l: t('closingBalance'), v: opening + cashIn - cashOut, c: 'text-brand-700' },
          ].map(r => (
            <div key={r.l} className="bg-white p-4"><div className="text-xs font-semibold text-slate-500">{r.l}</div><div className={`num mt-1 text-base font-extrabold ${r.c}`}>{money(r.v)}</div></div>
          ))}
        </div>
        {day.length === 0 ? <Empty text={`${fmtDate(date)}: ${t('noCashEntries')}`} /> : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {day.map(x => {
              const e = effect(x, sel)
              return (
                <Link key={x.id} to={`/txn/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{txnTitle(t, x)}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <Badge>{t(x.type)}</Badge><span>{x.no}</span>
                      {sel === 'all' && <span>{accounts.find(a => a.id === x.accountId)?.name}</span>}
                    </div>
                  </div>
                  <div className={`num shrink-0 font-bold ${e >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{e >= 0 ? '+' : '−'}{money(Math.abs(e))}</div>
                </Link>
              )
            })}
          </div>
        )}
      </Card>

      {modal === 'transfer' && <TransferForm onClose={() => setModal(null)} />}
      {modal === 'adjust' && <AdjustForm balanceOf={id => balance(id)} onClose={() => setModal(null)} />}
      {modal === 'new' && <AccountForm onClose={() => setModal(null)} />}
      {modal && typeof modal === 'object' && <AccountForm account={modal} onClose={() => setModal(null)} />}
    </div>
  )
}
