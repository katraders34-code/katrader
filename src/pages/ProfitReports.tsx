import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { cashDir, db, lineCost, profitOf, salesSign, type Txn } from '../db'
import { catLabel, useT } from '../i18n'
import { fmtDate, money, num, today } from '../lib'
import { Card, Chips, Empty, inputCls, PageHead } from '../ui'

type Tab = 'summary' | 'items' | 'daily' | 'monthly' | 'parties'
type Preset = 'today' | 'month' | 'last' | 'all' | 'custom'
interface Agg { sales: number; cost: number; profit: number; expenses: number; qty: number }
const zero = (): Agg => ({ sales: 0, cost: 0, profit: 0, expenses: 0, qty: 0 })
const pct = (profit: number, sales: number) => (sales ? `${((profit / sales) * 100).toFixed(1)}%` : '—')

function Row({ label, value, bold, tone = '', text }: { label: string; value?: number; bold?: boolean; tone?: string; text?: string }) {
  return (
    <div className={`flex justify-between py-2 text-sm ${bold ? 'border-t border-slate-200 text-base font-extrabold' : ''}`}>
      <span className={bold ? '' : 'text-slate-600'}>{label}</span><span className={`num font-semibold ${tone}`}>{text ?? money(value ?? 0)}</span>
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
            {head.map((h, i) => <th key={h} className={`whitespace-nowrap px-4 py-2.5 font-semibold ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(r => (
            <tr key={r.key}>{r.cells.map((c, i) => <td key={i} className={`num whitespace-nowrap px-4 py-2.5 ${i ? 'text-right' : 'font-semibold'}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const tone = (v: number) => (v < 0 ? 'text-rose-600' : 'text-emerald-600')
const Profit = ({ v }: { v: number }) => <span className={`font-bold ${tone(v)}`}>{money(v)}</span>

export default function ProfitReports() {
  const t = useT()
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'summary')
  const [preset, setPreset] = useState<Preset>('month')
  const now = today()
  const [from, setFrom] = useState(now.slice(0, 8) + '01')
  const [to, setTo] = useState(now)
  const all = useLiveQuery(() => db.txns.toArray()) ?? []
  const items = useLiveQuery(() => db.items.toArray()) ?? []
  const parties = useLiveQuery(() => db.parties.toArray()) ?? []
  const accounts = useLiveQuery(() => db.accounts.toArray()) ?? []

  const pick = (p: Preset) => {
    setPreset(p)
    if (p === 'today') { setFrom(now); setTo(now) }
    if (p === 'month') { setFrom(now.slice(0, 8) + '01'); setTo(now) }
    if (p === 'last') {
      const d = new Date(now.slice(0, 8) + '01T00:00:00'); d.setDate(0)
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      setFrom(ym + '-01'); setTo(`${ym}-${String(d.getDate()).padStart(2, '0')}`)
    }
  }
  const txns = all.filter(x => preset === 'all' || (x.date >= from && x.date <= to))

  const group = (key: (x: Txn) => string | undefined) => {
    const m = new Map<string, Agg>()
    for (const x of txns) {
      const k = key(x)
      if (!k) continue
      const a = m.get(k) ?? zero()
      const s = salesSign(x)
      a.sales += s * x.total; a.cost += s * lineCost(x.lines ?? []); a.profit += profitOf(x)
      if (x.type === 'expense') a.expenses += x.total
      m.set(k, a)
    }
    return m
  }
  const tot = group(() => 'all').get('all') ?? zero()
  const returns = txns.filter(x => x.type === 'sale_return').reduce((s, x) => s + x.total, 0)
  const purchases = txns.reduce((s, x) => s + (x.type === 'purchase' ? x.total : x.type === 'purchase_return' ? -x.total : 0), 0)
  const cashIn = txns.reduce((s, x) => s + (cashDir(x.type) > 0 ? x.paid : 0), 0)
  const cashOut = txns.reduce((s, x) => s + (cashDir(x.type) < 0 ? x.paid : 0), 0)
  const expCats = new Map<string, number>()
  txns.filter(x => x.type === 'expense').forEach(x => expCats.set(x.category ?? 'other', (expCats.get(x.category ?? 'other') ?? 0) + x.total))

  const itemAgg = new Map<string, Agg>()
  for (const x of txns) {
    const s = salesSign(x)
    if (!s) continue
    for (const l of x.lines ?? []) {
      const a = itemAgg.get(l.name) ?? zero()
      a.qty += s * l.qty; a.sales += s * l.qty * l.rate; a.cost += s * l.qty * l.cost; a.profit += s * l.qty * (l.rate - l.cost)
      itemAgg.set(l.name, a)
    }
  }

  const stockValue = items.reduce((s, i) => s + Math.max(i.stock, 0) * i.purchasePrice, 0)
  const receivable = parties.filter(p => p.balance > 0).reduce((s, p) => s + p.balance, 0)
  const payable = -parties.filter(p => p.balance < 0).reduce((s, p) => s + p.balance, 0)
  const money_ = accounts.reduce((s, a) => s + a.opening, 0) + all.reduce((s, x) => s + (x.type === 'transfer' ? 0 : cashDir(x.type) * x.paid), 0)

  const periodRows = (m: Map<string, Agg>, label: (k: string) => string) =>
    [...m].filter(([, a]) => a.sales || a.expenses).sort((a, b) => b[0].localeCompare(a[0])).map(([k, a]) => ({
      key: k, cells: [label(k), money(a.sales), <Profit v={a.profit} />, pct(a.profit, a.sales), money(a.expenses), <Profit v={a.profit - a.expenses} />],
    }))
  const periodHead = (first: string) => [first, t('totalSales'), t('grossProfit'), t('profitRatio'), t('expenses'), t('netProfit')]
  const monthLabel = (k: string) => new Date(k + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })

  const tables: Record<Exclude<Tab, 'summary'>, { head: string[]; rows: { key: string; cells: ReactNode[] }[] }> = {
    items: {
      head: [t('item'), t('qty'), t('totalSales'), t('costOfGoods'), t('profit'), t('profitRatio')],
      rows: [...itemAgg].sort((a, b) => b[1].profit - a[1].profit).map(([k, a]) => ({ key: k, cells: [k, num(a.qty), money(a.sales), money(a.cost), <Profit v={a.profit} />, pct(a.profit, a.sales)] })),
    },
    daily: { head: periodHead(t('date')), rows: periodRows(group(x => x.date), fmtDate) },
    monthly: { head: periodHead(t('month')), rows: periodRows(group(x => x.date.slice(0, 7)), monthLabel) },
    parties: {
      head: [t('party'), t('totalSales'), t('profit'), t('profitRatio')],
      rows: [...group(x => (salesSign(x) ? x.partyName : undefined))].sort((a, b) => b[1].profit - a[1].profit)
        .map(([k, a]) => ({ key: k, cells: [k, money(a.sales), <Profit v={a.profit} />, pct(a.profit, a.sales)] })),
    },
  }

  return (
    <div>
      <Link to="/reports" className="no-print mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600"><ArrowLeft className="size-4" />{t('reports')}</Link>
      <PageHead title={t('profitLoss')} sub={t('reportsSub')} />
      <div className="mb-4 space-y-3">
        <Chips value={tab} onChange={setTab} options={[
          { value: 'summary', label: t('profitLoss') }, { value: 'items', label: t('itemProfit') }, { value: 'daily', label: t('dailyProfit') },
          { value: 'monthly', label: t('monthlyProfit') }, { value: 'parties', label: t('partyProfit') },
        ]} />
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40"><select className={inputCls} value={preset} onChange={e => pick(e.target.value as Preset)} aria-label={t('period')}>
            <option value="today">{t('today')}</option><option value="month">{t('thisMonth')}</option><option value="last">{t('lastMonth')}</option>
            <option value="all">{t('allTime')}</option><option value="custom">{t('customRange')}</option>
          </select></div>
          {preset !== 'all' && (
            <>
              <div className="w-40"><input className={inputCls} type="date" value={from} aria-label={t('from')} onChange={e => { setFrom(e.target.value); setPreset('custom') }} /></div>
              <span className="text-slate-400">→</span>
              <div className="w-40"><input className={inputCls} type="date" value={to} aria-label={t('to')} onChange={e => { setTo(e.target.value); setPreset('custom') }} /></div>
            </>
          )}
        </div>
      </div>

      {tab !== 'summary' ? (
        <Card className="overflow-hidden">
          {tables[tab].rows.length ? <Table {...tables[tab]} /> : <Empty text={t('plHint')} />}
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-1 text-sm font-bold">{t('profitLoss')}</h2>
            <Row label={t('totalSales')} value={tot.sales + returns} />
            <Row label={t('sale_return')} value={-returns} />
            <Row label={t('costOfGoods')} value={-tot.cost} />
            <Row label={t('grossProfit')} value={tot.profit} tone={tone(tot.profit)} />
            <Row label={t('profitRatio')} text={pct(tot.profit, tot.sales)} />
            <Row label={t('expenses')} value={-tot.expenses} />
            {[...expCats].sort((a, b) => b[1] - a[1]).map(([c, v]) => (
              <div key={c} className="flex justify-between py-1 pl-4 text-xs text-slate-500"><span>{catLabel(t, c)}</span><span className="num">{money(v)}</span></div>
            ))}
            <Row label={t('netProfit')} value={tot.profit - tot.expenses} bold tone={tone(tot.profit - tot.expenses)} />
            {tot.sales === 0 && <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">{t('plHint')}</p>}
          </Card>

          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="mb-1 text-sm font-bold">{t('cashFlow')}</h2>
              <Row label={t('cashIn')} value={cashIn} tone="text-emerald-600" />
              <Row label={t('cashOut')} value={-cashOut} tone="text-rose-600" />
              <Row label={t('netCash')} value={cashIn - cashOut} bold />
              <Row label={t('totalPurchases')} value={purchases} />
            </Card>
            <Card className="p-4">
              <h2 className="mb-1 text-sm font-bold">{t('positionToday')}</h2>
              <Row label={t('cashBank')} value={money_} />
              <Row label={t('stockValue')} value={stockValue} />
              <Row label={t('totalReceivable')} value={receivable} />
              <Row label={t('totalPayable')} value={-payable} />
              <Row label={t('netPosition')} value={money_ + stockValue + receivable - payable} bold />
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
