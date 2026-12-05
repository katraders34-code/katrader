import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownLeft, ArrowUpRight, Boxes, ChevronRight, HandCoins, ShoppingCart, TrendingUp, TriangleAlert, Truck, Wallet } from 'lucide-react'
import { belowCost, cashDir, db, itemStatus, profitOf, salesSign } from '../db'
import { ExpenseForm, PaymentForm } from '../forms'
import { txnTitle, useT } from '../i18n'
import { fmtDate, money, today } from '../lib'
import { Card, Empty } from '../ui'

function Stat({ label, value, sub, icon: Icon, tone }: { label: string; value: string; sub?: string; icon: typeof Wallet; tone: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-500">{label}</div>
          <div className="num mt-1.5 text-lg font-extrabold tracking-tight sm:text-2xl">{value}</div>
          {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
        </div>
        <span className={`hidden size-10 shrink-0 place-items-center rounded-xl sm:grid ${tone}`}><Icon className="size-5" /></span>
      </div>
    </Card>
  )
}

function Bars({ rows, color }: { rows: { id: string; name: string; value: number }[]; color: string }) {
  const max = Math.max(...rows.map(r => r.value), 1)
  return (
    <div className="space-y-3 p-4 pt-1">
      {rows.map(r => (
        <Link key={r.id} to={`/parties/${r.id}`} className="block">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-slate-700">{r.name}</span>
            <span className="num shrink-0 font-bold">{money(r.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${color}`} style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </Link>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const t = useT()
  const parties = useLiveQuery(() => db.parties.toArray()) ?? []
  const items = useLiveQuery(() => db.items.toArray()) ?? []
  const txns = useLiveQuery(() => db.txns.orderBy('date').reverse().toArray()) ?? []
  const [modal, setModal] = useState<'in' | 'out' | 'exp' | null>(null)

  const debtors = parties.filter(p => p.balance > 0).sort((a, b) => b.balance - a.balance)
  const creditors = parties.filter(p => p.balance < 0).sort((a, b) => a.balance - b.balance)
  const receivable = debtors.reduce((s, p) => s + p.balance, 0)
  const payable = -creditors.reduce((s, p) => s + p.balance, 0)
  const stockValue = items.reduce((s, i) => s + Math.max(i.stock, 0) * i.purchasePrice, 0)
  const day = today()
  const accounts = useLiveQuery(() => db.accounts.toArray()) ?? []
  const cash = accounts.reduce((s, a) => s + a.opening, 0) + txns.reduce((s, x) => s + (x.type === 'transfer' ? 0 : cashDir(x.type) * x.paid), 0)
  const todaySale = txns.filter(x => x.date === day).reduce((s, x) => s + salesSign(x) * x.total, 0)
  const todayProfit = txns.filter(x => x.date === day).reduce((s, x) => s + profitOf(x), 0)
  const monthSales = txns.filter(x => x.date.slice(0, 7) === day.slice(0, 7))
  const monthExp = txns.filter(x => x.type === 'expense' && x.date.slice(0, 7) === day.slice(0, 7)).reduce((s, x) => s + x.total, 0)
  const monthProfit = monthSales.reduce((s, x) => s + profitOf(x), 0) - monthExp

  const soon = new Date(); soon.setMonth(soon.getMonth() + 6)
  const alerts = [
    { f: 'out', label: t('outOfStock'), n: items.filter(i => itemStatus(i) === 'out').length, tone: 'bg-slate-100 text-slate-700' },
    { f: 'low', label: t('lowStock'), n: items.filter(i => itemStatus(i) === 'low').length, tone: 'bg-amber-50 text-amber-700' },
    { f: 'negative', label: t('negativeStock'), n: items.filter(i => itemStatus(i) === 'negative').length, tone: 'bg-rose-50 text-rose-700' },
    { f: 'loss', label: t('belowCost'), n: items.filter(belowCost).length, tone: 'bg-rose-50 text-rose-700' },
    { f: 'expiry', label: t('expiringSoon'), n: items.filter(i => i.expiry && i.stock > 0 && new Date(i.expiry) <= soon).length, tone: 'bg-amber-50 text-amber-700' },
  ]

  const quick = [
    { label: t('newSale'), icon: ShoppingCart, to: '/sale', cls: 'bg-brand-600 text-white' },
    { label: t('newPurchase'), icon: Truck, to: '/purchase', cls: 'bg-white text-slate-800 border border-slate-200' },
    { label: t('receivePayment'), icon: ArrowDownLeft, on: () => setModal('in'), cls: 'bg-emerald-600 text-white' },
    { label: t('makePayment'), icon: ArrowUpRight, on: () => setModal('out'), cls: 'bg-white text-slate-800 border border-slate-200' },
    { label: t('addExpense'), icon: Wallet, on: () => setModal('exp'), cls: 'bg-white text-slate-800 border border-slate-200' },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t('welcome')}</h1>
        <p className="text-sm text-slate-500">{fmtDate(day)} · {t('tagline')}</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {quick.map(q => {
          const cls = `flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold shadow-sm transition hover:brightness-95 ${q.cls}`
          const body = <><q.icon className="size-5 shrink-0" /><span className="leading-tight">{q.label}</span></>
          return q.to ? <Link key={q.label} to={q.to} className={cls}>{body}</Link> : <button key={q.label} type="button" onClick={q.on} className={cls}>{body}</button>
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label={t('totalReceivable')} value={money(receivable)} sub={`${debtors.length} ${t('parties')}`} icon={HandCoins} tone="bg-emerald-50 text-emerald-600" />
        <Stat label={t('totalPayable')} value={money(payable)} sub={`${creditors.length} ${t('suppliers')}`} icon={ArrowUpRight} tone="bg-rose-50 text-rose-600" />
        <Stat label={t('stockValue')} value={money(stockValue)} sub={`${items.filter(i => i.stock > 0).length} ${t('itemsInStock')}`} icon={Boxes} tone="bg-brand-50 text-brand-600" />
        <Stat label={t('cashBank')} value={money(cash)} sub={`${accounts.length} ${t('accounts')}`} icon={Wallet} tone="bg-amber-50 text-amber-600" />
        <Stat label={t('todaySale')} value={money(todaySale)} sub={`${t('todayProfit')}: ${money(todayProfit)}`} icon={ShoppingCart} tone="bg-sky-50 text-sky-600" />
        <Stat label={t('monthProfit')} value={money(monthProfit)} sub={t('afterExpenses')} icon={TrendingUp} tone="bg-violet-50 text-violet-600" />
      </div>

      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold"><TriangleAlert className="size-4 text-amber-500" />{t('needsAttention')}</div>
        <div className="flex flex-wrap gap-2">
          {alerts.map(a => (
            <Link key={a.f} to={`/items?f=${a.f}`} className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${a.n ? a.tone : 'bg-slate-50 text-slate-400'}`}>
              <span className="num text-base font-extrabold">{a.n}</span>{a.label}
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between p-4">
            <h2 className="text-sm font-bold">{t('topReceivables')}</h2>
            <Link to="/parties?f=receive" className="inline-flex items-center text-xs font-semibold text-brand-600">{t('viewAll')}<ChevronRight className="size-4" /></Link>
          </div>
          {debtors.length ? <Bars color="bg-emerald-500" rows={debtors.slice(0, 7).map(p => ({ id: p.id, name: p.name, value: p.balance }))} /> : <Empty text={t('nothingHere')} />}
        </Card>
        <Card>
          <div className="flex items-center justify-between p-4">
            <h2 className="text-sm font-bold">{t('topPayables')}</h2>
            <Link to="/parties?f=pay" className="inline-flex items-center text-xs font-semibold text-brand-600">{t('viewAll')}<ChevronRight className="size-4" /></Link>
          </div>
          {creditors.length ? <Bars color="bg-rose-500" rows={creditors.slice(0, 7).map(p => ({ id: p.id, name: p.name, value: -p.balance }))} /> : <Empty text={t('nothingHere')} />}
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between p-4">
          <h2 className="text-sm font-bold">{t('recentTxns')}</h2>
          <Link to="/transactions" className="inline-flex items-center text-xs font-semibold text-brand-600">{t('viewAll')}<ChevronRight className="size-4" /></Link>
        </div>
        {txns.length === 0 ? <Empty text={t('noTxnsYet')} /> : (
          <div className="divide-y divide-slate-100">
            {txns.slice(0, 6).map(x => (
              <Link key={x.id} to={`/txn/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{txnTitle(t, x)}</div>
                  <div className="text-xs text-slate-500">{t(x.type)} · {x.no} · {fmtDate(x.date)}</div>
                </div>
                <div className="num shrink-0 font-bold">{money(x.total)}</div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {modal === 'in' && <PaymentForm mode="payment_in" parties={parties} onClose={() => setModal(null)} />}
      {modal === 'out' && <PaymentForm mode="payment_out" parties={parties} onClose={() => setModal(null)} />}
      {modal === 'exp' && <ExpenseForm onClose={() => setModal(null)} />}
    </div>
  )
}
