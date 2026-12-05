import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useT, type Key } from '../i18n'
import { REPORTS, type Group } from '../reports'
import { Card, PageHead, SearchBox } from '../ui'

/** Munafe wali reports ka apna page hai (ProfitReports) */
const PROFIT: { to: string; title: Key; group: Group }[] = [
  { to: '/reports/profit', title: 'profitLoss', group: 'grp_txn' },
  { to: '/reports/profit?tab=daily', title: 'dailyProfit', group: 'grp_txn' },
  { to: '/reports/profit?tab=monthly', title: 'monthlyProfit', group: 'grp_txn' },
  { to: '/reports/profit?tab=parties', title: 'partyProfit', group: 'grp_party' },
  { to: '/reports/profit?tab=items', title: 'itemProfit', group: 'grp_item' },
]
const GROUPS: Group[] = ['grp_txn', 'grp_party', 'grp_item', 'grp_business', 'grp_expense', 'grp_order']

export default function Reports() {
  const t = useT()
  const [q, setQ] = useState('')
  const all = [...PROFIT, ...REPORTS.map(r => ({ to: `/reports/${r.id}`, title: r.title, group: r.group }))]
  const s = q.trim().toLowerCase()

  return (
    <div>
      <PageHead title={t('reports')} sub={t('reportsSub')} />
      <div className="mb-4"><SearchBox value={q} onChange={setQ} placeholder={t('reports') + '…'} /></div>
      <div className="grid gap-4 md:grid-cols-2">
        {GROUPS.map(g => {
          const list = all.filter(r => r.group === g && t(r.title).toLowerCase().includes(s))
          if (!list.length) return null
          return (
            <Card key={g} className="h-fit overflow-hidden">
              <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold">{t(g)}</h2>
              <div className="divide-y divide-slate-100">
                {list.map(r => (
                  <Link key={r.to} to={r.to} className="flex items-center justify-between px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
                    {t(r.title)}<ChevronRight className="size-4 text-slate-300" />
                  </Link>
                ))}
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
