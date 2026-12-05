import { useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { ChartColumn, ClipboardList, FileText, Landmark, Languages, PackageMinus, PackagePlus, Undo2, LayoutDashboard, LayoutGrid, Package, Receipt, Settings as SettingsIcon, ShoppingCart, Truck, Users, Wallet, Wifi, WifiOff } from 'lucide-react'
import { useLang, useT, type Key } from './i18n'
import Dashboard from './pages/Dashboard'
import Invoice from './pages/Invoice'
import Parties from './pages/Parties'
import PartyDetail from './pages/PartyDetail'
import Items from './pages/Items'
import Transactions from './pages/Transactions'
import TxnView from './pages/TxnView'
import Expenses from './pages/Expenses'
import Cash from './pages/Cash'
import Reports from './pages/Reports'
import ProfitReports from './pages/ProfitReports'
import ReportView from './pages/ReportView'
import Settings from './pages/Settings'

interface NavItem { to: string; icon: typeof Users; key: Key; head?: Key }
/** head = is item se pehle sidebar mein chhota sa heading */
const NAV: NavItem[] = [
  { to: '/', icon: LayoutDashboard, key: 'dashboard' },
  { to: '/sale', icon: ShoppingCart, key: 'newSale', head: 'sale' },
  { to: '/sale-return', icon: Undo2, key: 'sale_return' },
  { to: '/estimate', icon: FileText, key: 'estimate' },
  { to: '/sale-order', icon: ClipboardList, key: 'sale_order' },
  { to: '/purchase', icon: Truck, key: 'newPurchase', head: 'purchase' },
  { to: '/purchase-return', icon: PackageMinus, key: 'purchase_return' },
  { to: '/purchase-order', icon: PackagePlus, key: 'purchase_order' },
  { to: '/parties', icon: Users, key: 'parties', head: 'business' },
  { to: '/items', icon: Package, key: 'stock' },
  { to: '/cash', icon: Landmark, key: 'cashBank' },
  { to: '/transactions', icon: Receipt, key: 'transactions' },
  { to: '/expenses', icon: Wallet, key: 'expenses' },
  { to: '/reports', icon: ChartColumn, key: 'reports' },
  { to: '/settings', icon: SettingsIcon, key: 'settings' },
]
const MOBILE = ['/', '/sale', '/parties', '/items']

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine)
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  return on
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-9 place-items-center rounded-xl bg-brand-600 text-sm font-black tracking-tight text-white shadow-sm">KA</div>
      <div className="leading-tight">
        <div className="text-sm font-extrabold tracking-tight text-slate-900">K.A TRADER'S</div>
        <div className="text-[10px] font-semibold tracking-[0.2em] text-brand-600">WHOLESALE</div>
      </div>
    </div>
  )
}

function StatusPill() {
  const t = useT()
  const on = useOnline()
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
      {on ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
      {on ? t('online') : t('offline')}
    </span>
  )
}

function LangToggle() {
  const { lang, setLang } = useLang()
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'ur' : 'en')}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
    >
      <Languages className="size-3.5" />
      {lang === 'en' ? 'Roman Urdu' : 'English'}
    </button>
  )
}

function More() {
  const t = useT()
  return (
    <div className="grid grid-cols-2 gap-3">
      {NAV.filter(n => !MOBILE.includes(n.to)).map(n => (
        <NavLink key={n.to} to={n.to} className="flex flex-col items-start gap-3 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><n.icon className="size-5" /></span>
          <span className="text-sm font-semibold">{t(n.key)}</span>
        </NavLink>
      ))}
    </div>
  )
}

export default function App() {
  const t = useT()
  return (
    <div className="min-h-full lg:pl-60">
      <aside className="no-print fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="px-5 py-5"><Logo /></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {NAV.map(n => (
            <div key={n.to}>
              {n.head && <div className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">{t(n.head)}</div>}
              <NavLink
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                <n.icon className="size-[18px]" />
                {t(n.key)}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-4">
          <StatusPill />
          <LangToggle />
        </div>
      </aside>

      <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-2"><StatusPill /><LangToggle /></div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/sale" element={<Invoice key="sale" type="sale" />} />
          <Route path="/purchase" element={<Invoice key="purchase" type="purchase" />} />
          <Route path="/sale-return" element={<Invoice key="sale_return" type="sale_return" />} />
          <Route path="/purchase-return" element={<Invoice key="purchase_return" type="purchase_return" />} />
          <Route path="/estimate" element={<Invoice key="estimate" type="estimate" />} />
          <Route path="/sale-order" element={<Invoice key="sale_order" type="sale_order" />} />
          <Route path="/purchase-order" element={<Invoice key="purchase_order" type="purchase_order" />} />
          <Route path="/cash" element={<Cash />} />
          <Route path="/parties" element={<Parties />} />
          <Route path="/parties/:id" element={<PartyDetail />} />
          <Route path="/items" element={<Items />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/txn/:id" element={<TxnView />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/reports/profit" element={<ProfitReports />} />
          <Route path="/reports/:id" element={<ReportView />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/more" element={<More />} />
        </Routes>
      </main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[...NAV.filter(n => MOBILE.includes(n.to)), { to: '/more', icon: LayoutGrid, key: 'more' as Key }].map(n => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${isActive ? 'text-brand-600' : 'text-slate-500'}`}
          >
            <n.icon className="size-5" />
            {t(n.key === 'newSale' ? 'sale' : n.key)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
