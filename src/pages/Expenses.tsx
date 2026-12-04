import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { db } from '../db'
import { ExpenseForm } from '../forms'
import { useT, type Key } from '../i18n'
import { fmtDate, money, today } from '../lib'
import { Btn, Card, Empty, PageHead } from '../ui'

export default function Expenses() {
  const t = useT()
  const [add, setAdd] = useState(false)
  const list = (useLiveQuery(() => db.txns.where('type').equals('expense').toArray()) ?? []).sort((a, b) => b.date.localeCompare(a.date))
  const month = today().slice(0, 7)
  const thisMonth = list.filter(x => x.date.startsWith(month))
  const byCat = new Map<string, number>()
  thisMonth.forEach(x => byCat.set(x.category ?? 'other', (byCat.get(x.category ?? 'other') ?? 0) + x.total))
  const monthTotal = thisMonth.reduce((s, x) => s + x.total, 0)

  return (
    <div>
      <PageHead title={t('expenses')} sub={`${t('thisMonth')}: ${money(monthTotal)}`}>
        <Btn onClick={() => setAdd(true)}><Plus className="size-4" />{t('addExpense')}</Btn>
      </PageHead>
      {byCat.size > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[...byCat].sort((a, b) => b[1] - a[1]).map(([c, v]) => (
            <Card key={c} className="p-4"><div className="text-xs font-semibold text-slate-500">{t(('cat_' + c) as Key)}</div><div className="num mt-1 text-lg font-extrabold">{money(v)}</div></Card>
          ))}
        </div>
      )}
      <Card>
        {list.length === 0 ? <Empty text={t('noExpensesYet')} /> : (
          <div className="divide-y divide-slate-100">
            {list.map(x => (
              <Link key={x.id} to={`/txn/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="font-semibold">{t(('cat_' + (x.category ?? 'other')) as Key)}</div>
                  <div className="truncate text-xs text-slate-500">{fmtDate(x.date)} · {t(x.method)}{x.note ? ` · ${x.note}` : ''}</div>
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
