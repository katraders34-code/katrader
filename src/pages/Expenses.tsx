import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { db } from '../db'
import { ExpenseForm, useAccounts } from '../forms'
import { catLabel, useT } from '../i18n'
import { fmtDate, money, today } from '../lib'
import { Btn, Card, Chips, Empty, PageHead } from '../ui'

export default function Expenses() {
  const t = useT()
  const [add, setAdd] = useState(false)
  const [period, setPeriod] = useState<'month' | 'all'>('month')
  const accounts = new Map(useAccounts().map(a => [a.id, a.name]))
  const all = (useLiveQuery(() => db.txns.where('type').equals('expense').toArray()) ?? []).sort((a, b) => b.date.localeCompare(a.date))
  const list = period === 'all' ? all : all.filter(x => x.date.startsWith(today().slice(0, 7)))
  const byCat = new Map<string, number>()
  list.forEach(x => byCat.set(x.category ?? 'other', (byCat.get(x.category ?? 'other') ?? 0) + x.total))
  const total = list.reduce((s, x) => s + x.total, 0)

  return (
    <div>
      <PageHead title={t('expenses')} sub={`${t('total')}: ${money(total)}`}>
        <Btn onClick={() => setAdd(true)}><Plus className="size-4" />{t('addExpense')}</Btn>
      </PageHead>
      <div className="mb-4">
        <Chips value={period} onChange={setPeriod} options={[{ value: 'month', label: t('thisMonth') }, { value: 'all', label: t('allTime') }]} />
      </div>
      {byCat.size > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[...byCat].sort((a, b) => b[1] - a[1]).map(([c, v]) => (
            <Card key={c} className="p-4">
              <div className="text-xs font-semibold text-slate-500">{catLabel(t, c)}</div>
              <div className="num mt-1 text-lg font-extrabold">{money(v)}</div>
              <div className="text-xs text-slate-400">{total ? ((v / total) * 100).toFixed(0) : 0}%</div>
            </Card>
          ))}
        </div>
      )}
      <Card>
        {list.length === 0 ? <Empty text={t('noExpensesYet')} /> : (
          <div className="divide-y divide-slate-100">
            {list.map(x => (
              <Link key={x.id} to={`/txn/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="font-semibold">{catLabel(t, x.category)}</div>
                  <div className="truncate text-xs text-slate-500">{fmtDate(x.date)} · {accounts.get(x.accountId) ?? ''}{x.note ? ` · ${x.note}` : ''}</div>
                </div>
                <div className="num shrink-0 font-bold">{money(x.total)}</div>
              </Link>
            ))}
          </div>
        )}
      </Card>
      {add && <ExpenseForm onClose={() => setAdd(false)} />}
    </div>
  )
}
