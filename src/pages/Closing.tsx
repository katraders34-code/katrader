import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Lock, LockOpen, Printer } from 'lucide-react'
import { balanceEffect, cashEffect, closeBooks, db, exportBackup, lineCost, profitOf, reopenBooks, salesSign, stockDir, type Closing as ClosingRec } from '../db'
import { useT } from '../i18n'
import { BUSINESS, fmtDate, money, num, today } from '../lib'
import { Badge, Btn, Card, confirmDialog, Field, inputCls, PageHead, toast } from '../ui'

/** Saal (ya kisi bhi muddat) ki closing: audit statement + is tareekh tak hisaab lock */
export default function Closing() {
  const t = useT()
  const [date, setDate] = useState(today())
  const data = useLiveQuery(async () => ({
    txns: await db.txns.toArray(),
    items: (await db.items.toArray()).sort((a, b) => a.name.localeCompare(b.name)),
    parties: await db.parties.toArray(),
    accounts: await db.accounts.toArray(),
    closedOn: ((await db.meta.get('closedOn'))?.value as string) ?? '',
    closings: ((await db.meta.get('closings'))?.value as ClosingRec[]) ?? [],
  }))

  const s = useMemo(() => {
    if (!data) return null
    const after = data.txns.filter(x => x.date > date)
    const upTo = data.txns.filter(x => x.date <= date)
    // Is tareekh par stock: aaj ke stock se baad wali entries wapas
    const stock = data.items.map(i => {
      const later = after.reduce((s, x) => s + stockDir(x.type) * (x.lines ?? []).filter(l => l.itemId === i.id).reduce((q, l) => q + l.qty, 0), 0)
      const qty = i.stock - later
      return { i, qty, value: Math.max(qty, 0) * i.purchasePrice }
    }).filter(r => r.qty !== 0)
    const bal = data.parties.map(p => ({ p, b: p.balance - after.filter(x => x.partyId === p.id).reduce((s, x) => s + balanceEffect(x), 0) }))
    const accounts = data.accounts.map(a => ({ a, b: a.opening + upTo.reduce((s, x) => s + cashEffect(x, a.id), 0) }))
    // Munafa: pichli closing ke baad se is tareekh tak
    const period = upTo.filter(x => !data.closedOn || x.date > data.closedOn || data.closedOn >= date)
    const sale = period.reduce((s, x) => s + salesSign(x) * x.total, 0)
    const cogs = period.reduce((s, x) => s + salesSign(x) * lineCost(x.lines ?? []), 0)
    const expenses = period.filter(x => x.type === 'expense').reduce((s, x) => s + x.total, 0)
    const gross = period.reduce((s, x) => s + profitOf(x), 0)
    return {
      stock, accounts, sale, cogs, gross, expenses, profit: gross - expenses,
      from: period.reduce((m, x) => (m && m < x.date ? m : x.date), ''),
      stockValue: stock.reduce((s, r) => s + r.value, 0),
      receivable: bal.filter(r => r.b > 0).reduce((s, r) => s + r.b, 0),
      payable: -bal.filter(r => r.b < 0).reduce((s, r) => s + r.b, 0),
      cashBank: accounts.reduce((s, r) => s + r.b, 0),
    }
  }, [data, date])

  if (!data || !s) return null
  const worth = s.cashBank + s.receivable + s.stockValue - s.payable

  const close = async () => {
    if (!(await confirmDialog({ title: t('closeBooks'), text: `${t('confirmClose')} (${fmtDate(date)})`, yes: t('closeBooks'), no: t('cancel'), danger: true }))) return
    // Pehle poora backup download: yehi audit ki asal copy hai
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `ka-traders-closing-${date}.json`; a.click()
    URL.revokeObjectURL(url)
    await closeBooks({ date, doneAt: Date.now(), sale: s.sale, profit: s.profit, expenses: s.expenses, stockValue: s.stockValue, receivable: s.receivable, payable: s.payable, cashBank: s.cashBank })
    toast(t('booksClosed'))
  }
  const reopen = async () => {
    if (!(await confirmDialog({ title: t('reopenBooks'), text: t('confirmReopen'), yes: t('reopenBooks'), no: t('cancel'), danger: true }))) return
    await reopenBooks()
    toast(t('saved'))
  }

  const Row = ({ l, v, b, c }: { l: string; v: number; b?: boolean; c?: string }) => (
    <div className={`flex justify-between py-1.5 text-sm ${b ? 'border-t border-slate-200 font-extrabold' : ''}`}><span className={b ? '' : 'text-slate-600'}>{l}</span><span className={`num ${c ?? ''}`}>{money(v)}</span></div>
  )

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="no-print"><Link to="/settings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600"><ArrowLeft className="size-4" />{t('settings')}</Link></div>
      <PageHead title={t('closingTitle')} sub={t('closingSub')}>
        <Btn variant="ghost" onClick={() => window.print()}><Printer className="size-4" />{t('print')}</Btn>
      </PageHead>

      <Card className="no-print p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48"><Field label={t('closingDate')}><input className={inputCls} type="date" value={date} max={today()} onChange={e => setDate(e.target.value || today())} /></Field></div>
          {data.closedOn
            ? <Badge tone="amber"><Lock className="mr-1 inline size-3" />{t('closedTill')}: {fmtDate(data.closedOn)}</Badge>
            : <Badge tone="green">{t('booksOpen')}</Badge>}
          <div className="ml-auto flex flex-wrap gap-2">
            {data.closedOn && <Btn variant="ghost" onClick={reopen}><LockOpen className="size-4" />{t('reopenBooks')}</Btn>}
            <Btn variant="dangerSolid" onClick={close} disabled={!!data.closedOn && date <= data.closedOn}><Lock className="size-4" />{t('closeBooks')}</Btn>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{t('closeHelp')}</p>
      </Card>

      <Card className="p-5">
        <div className="mb-4 border-b border-slate-200 pb-3">
          <div className="text-lg font-black text-brand-700">{BUSINESS.name}</div>
          <div className="text-sm font-semibold">{t('closingTitle')}: {fmtDate(date)}</div>
          {s.from && <div className="text-xs text-slate-500">{t('period')}: {fmtDate(s.from)} → {fmtDate(date)}</div>}
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t('profitLoss')}</h3>
            <Row l={t('netSale')} v={s.sale} />
            <Row l={t('cogs')} v={-s.cogs} />
            <Row l={t('grossProfit')} v={s.gross} b />
            <Row l={t('expenses')} v={-s.expenses} />
            <Row l={t('netProfit')} v={s.profit} b c={s.profit < 0 ? 'text-rose-600' : 'text-emerald-600'} />
          </div>
          <div>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t('balanceSheet')}</h3>
            {s.accounts.map(r => <Row key={r.a.id} l={r.a.name} v={r.b} c={r.b < 0 ? 'text-rose-600' : ''} />)}
            <Row l={t('totalReceivable')} v={s.receivable} />
            <Row l={t('stockValue')} v={s.stockValue} />
            <Row l={t('totalPayable')} v={-s.payable} />
            <Row l={t('netWorth')} v={worth} b />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold">{t('closingStock')} ({s.stock.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <th className="px-4 py-2 text-left font-semibold">{t('itemName')}</th>
              <th className="px-3 py-2 text-right font-semibold">{t('qty')}</th>
              <th className="px-3 py-2 text-right font-semibold">{t('avgCost')}</th>
              <th className="px-4 py-2 text-right font-semibold">{t('value')}</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {s.stock.map(r => (
                <tr key={r.i.id}>
                  <td className="px-4 py-2">{r.i.name}</td>
                  <td className={`num px-3 py-2 text-right ${r.qty < 0 ? 'text-rose-600' : ''}`}>{num(r.qty)}</td>
                  <td className="num px-3 py-2 text-right">{num(r.i.purchasePrice)}</td>
                  <td className="num px-4 py-2 text-right font-semibold">{num(r.value)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t-2 border-slate-200 bg-slate-50/70 font-extrabold">
              <td className="px-4 py-2" colSpan={3}>{t('total')}</td><td className="num px-4 py-2 text-right">{num(s.stockValue)}</td>
            </tr></tfoot>
          </table>
        </div>
      </Card>

      {data.closings.length > 0 && (
        <Card className="no-print overflow-hidden">
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold">{t('pastClosings')}</h2>
          <div className="divide-y divide-slate-100 text-sm">
            {[...data.closings].reverse().map(c => (
              <div key={c.doneAt} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                <b>{fmtDate(c.date)}</b>
                <span className="text-slate-600">{t('netSale')} {money(c.sale)} · {t('netProfit')} {money(c.profit)} · {t('stockValue')} {money(c.stockValue)} · {t('cashBank')} {money(c.cashBank)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
