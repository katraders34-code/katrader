import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, lineCost, saleProfit } from '../db'
import { useT } from '../i18n'
import { money, num, today } from '../lib'
import { Card, Chips, Empty, PageHead } from '../ui'

type Period = 'month' | 'last' | 'all'

function Row({ label, value, bold, tone = '' }: { label: string; value: number; bold?: boolean; tone?: string }) {
  return (
    <div className={`flex justify-between py-2 text-sm ${bold ? 'border-t border-slate-200 text-base font-extrabold' : ''}`}>
      <span className={bold ? '' : 'text-slate-600'}>{label}</span><span className={`num font-semibold ${tone}`}>{money(value)}</span>
    </div>
  )
}

function BarList({ rows, color }: { rows: { name: string; value: number; right: string }[]; color: string }) {
  const max = Math.max(...rows.map(r => r.value), 1)
  return (
    <div className="space-y-3 p-4 pt-1">
      {rows.map(r => (
        <div key={r.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm"><span className="truncate font-medium text-slate-700">{r.name}</span><span className="num shrink-0 font-bold">{r.right}</span></div>
          <div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${color}`} style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  )
}

export default function Reports() {
  const t = useT()
  const [period, setPeriod] = useState<Period>('month')
  const all = useLiveQuery(() => db.txns.toArray()) ?? []
  const items = useLiveQuery(() => db.items.toArray()) ?? []
  const parties = useLiveQuery(() => db.parties.toArray()) ?? []

  const now = today()
  const d = new Date(now + 'T00:00:00'); d.setDate(1); d.setMonth(d.getMonth() - 1)
  const lastMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const txns = all.filter(x => period === 'all' || x.date.startsWith(period === 'month' ? now.slice(0, 7) : lastMonth))

  const sales = txns.filter(x => x.type === 'sale')
  const revenue = sales.reduce((s, x) => s + x.total, 0)
  const cogs = sales.reduce((s, x) => s + lineCost(x.lines ?? []), 0)
  const gross = sales.reduce((s, x) => s + saleProfit(x), 0)
  const expenses = txns.filter(x => x.type === 'expense').reduce((s, x) => s + x.total, 0)
  const purchases = txns.filter(x => x.type === 'purchase').reduce((s, x) => s + x.total, 0)
  const cashIn = txns.filter(x => x.type === 'sale' || x.type === 'payment_in').reduce((s, x) => s + x.paid, 0)
  const cashOut = txns.filter(x => x.type === 'purchase' || x.type === 'payment_out' || x.type === 'expense').reduce((s, x) => s + x.paid, 0)

  const sold = new Map<string, { qty: number; profit: number }>()
  sales.forEach(x => x.lines?.forEach(l => {
    const r = sold.get(l.name) ?? { qty: 0, profit: 0 }
    sold.set(l.name, { qty: r.qty + l.qty, profit: r.profit + l.qty * (l.rate - l.cost) })
  }))
  const topItems = [...sold].sort((a, b) => b[1].profit - a[1].profit).slice(0, 8)

  const brand = new Map<string, number>()
  items.forEach(i => brand.set(i.brand, (brand.get(i.brand) ?? 0) + Math.max(i.stock, 0) * i.purchasePrice))
  const brands = [...brand].filter(b => b[1] > 0).sort((a, b) => b[1] - a[1])

  const receivable = parties.filter(p => p.balance > 0).reduce((s, p) => s + p.balance, 0)
  const payable = -parties.filter(p => p.balance < 0).reduce((s, p) => s + p.balance, 0)
  const stockValue = [...brand.values()].reduce((s, v) => s + v, 0)

  return (
    <div>
      <PageHead title={t('reports')} sub={t('reportsSub')} />
      <div className="mb-4">
        <Chips value={period} onChange={setPeriod} options={[
          { value: 'month', label: t('thisMonth') }, { value: 'last', label: t('lastMonth') }, { value: 'all', label: t('allTime') },
        ]} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-1 text-sm font-bold">{t('profitLoss')}</h2>
          <Row label={t('totalSales')} value={revenue} />
          <Row label={t('costOfGoods')} value={-cogs} />
          <Row label={t('grossProfit')} value={gross} tone={gross < 0 ? 'text-rose-600' : 'text-emerald-600'} />
          <Row label={t('expenses')} value={-expenses} />
          <Row label={t('netProfit')} value={gross - expenses} bold tone={gross - expenses < 0 ? 'text-rose-600' : 'text-emerald-600'} />
          {sales.length === 0 && <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">{t('plHint')}</p>}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-1 text-sm font-bold">{t('cashFlow')}</h2>
            <Row label={t('cashIn')} value={cashIn} tone="text-emerald-600" />
            <Row label={t('cashOut')} value={-cashOut} tone="text-rose-600" />
            <Row label={t('totalPurchases')} value={purchases} />
          </Card>
          <Card className="p-4">
            <h2 className="mb-1 text-sm font-bold">{t('positionToday')}</h2>
            <Row label={t('stockValue')} value={stockValue} />
            <Row label={t('totalReceivable')} value={receivable} />
            <Row label={t('totalPayable')} value={-payable} />
            <Row label={t('netPosition')} value={stockValue + receivable - payable} bold />
          </Card>
        </div>

        <Card>
          <h2 className="p-4 text-sm font-bold">{t('stockByBrand')}</h2>
          {brands.length ? <BarList color="bg-brand-500" rows={brands.map(([name, v]) => ({ name, value: v, right: money(v) }))} /> : <Empty text={t('nothingHere')} />}
        </Card>
        <Card>
          <h2 className="p-4 text-sm font-bold">{t('topItems')}</h2>
          {topItems.length ? <BarList color="bg-emerald-500" rows={topItems.map(([name, r]) => ({ name, value: Math.max(r.profit, 0), right: `${num(r.qty)} ${t('pcs')} · ${money(r.profit)}` }))} /> : <Empty text={t('plHint')} />}
        </Card>
      </div>
    </div>
  )
}
