import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Plus, ChartColumn, ClipboardList, FileText, Landmark, Languages, PackageMinus, PackagePlus, Undo2, LayoutDashboard, LayoutGrid, Package, Receipt, Settings as SettingsIcon, ShoppingCart, Truck, Users, Wallet, Wifi, WifiOff } from 'lucide-react'
import { useLang, useT, type Key } from './i18n'
import { fmtDate, today } from './lib'
import { ConfirmHost, Toaster } from './ui'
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
import Closing from './pages/Closing'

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
const MOBILE = ['/', '/parties', '/items']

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

function Logo({ dark }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-black tracking-tight text-white shadow-md shadow-brand-600/30">KA</div>
      <div className="whitespace-nowrap leading-tight">
        <div className={`text-sm font-extrabold tracking-tight ${dark ? 'text-white' : 'text-slate-900'}`}>K.A TRADER'S</div>
        <div className={`text-[10px] font-semibold tracking-[0.2em] ${dark ? 'text-brand-300' : 'text-brand-600'}`}>WHOLESALE</div>
      </div>
    </div>
  )
}

function StatusPill() {
  const t = useT()
  const on = useOnline()
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
      <span className="relative flex size-2">
        {on && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
        <span className={`relative inline-flex size-2 rounded-full ${on ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      </span>
      {on ? <Wifi className="hidden size-3.5 sm:block" /> : <WifiOff className="size-3.5" />}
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
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 active:scale-95"
    >
      <Languages className="size-3.5" />
      {lang === 'en' ? <><span className="sm:hidden">Urdu</span><span className="hidden sm:inline">Roman Urdu</span></> : 'English'}
    </button>
  )
}

function More() {
  const t = useT()
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {NAV.filter(n => !MOBILE.includes(n.to)).map(n => (
        <NavLink key={n.to} to={n.to} className="flex flex-col items-start gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 transition active:scale-[0.97]">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><n.icon className="size-5" /></span>
          <span className="text-sm font-semibold">{t(n.key)}</span>
        </NavLink>
      ))}
    </div>
  )
}

export default function App() {
  const t = useT()
  const loc = useLocation()
  // Naya page khulne par upar se shuru ho
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  const mobileNav = (to: string) => NAV.find(n => n.to === to)!
  const tab = (n: { to: string; icon: typeof Users; key: Key }) => (
    <NavLink
      key={n.to}
      to={n.to}
      end={n.to === '/'}
      className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition active:scale-95 ${isActive ? 'text-brand-600' : 'text-slate-500'}`}
    >
      {({ isActive }) => (
        <>
          <span className={`grid h-7 w-12 place-items-center rounded-full transition ${isActive ? 'bg-brand-50' : ''}`}><n.icon className="size-5" /></span>
          {t(n.key)}
        </>
      )}
    </NavLink>
  )

  return (
    <div className="min-h-full lg:pl-64">
      {/* Har page badalne par upar chalti hui patti: pata chale ke kuch ho raha hai */}
      <div key={loc.key} className="no-print fixed inset-x-0 top-0 z-[80] h-0.5 origin-left animate-progress bg-gradient-to-r from-brand-400 to-brand-600" />

      <aside className="no-print fixed inset-y-0 left-0 hidden w-64 flex-col bg-ink lg:flex">
        <div className="px-5 pb-4 pt-5"><Logo dark /></div>
        <div className="px-3 pb-2">
          <Link to="/sale" className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-500 active:scale-[0.97]">
            <Plus className="size-4" />{t('newSale')}
          </Link>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {NAV.map(n => (
            <div key={n.to}>
              {n.head && <div className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">{t(n.head)}</div>}
              <NavLink
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'}`}
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-400" />}
                    <n.icon className={`size-[18px] ${isActive ? 'text-brand-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                    {t(n.key)}
                  </>
                )}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-3 text-[11px] leading-relaxed text-slate-500">Haroon Center, Boltan Market<br />Karachi</div>
      </aside>

      <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/70 bg-white/85 px-4 py-2.5 backdrop-blur-md lg:px-8">
        <div className="lg:hidden"><Logo /></div>
        <div className="hidden text-sm font-medium text-slate-500 lg:block">{fmtDate(today())}</div>
        <div className="flex items-center gap-2"><StatusPill /><LangToggle /></div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-32 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">
        <div key={loc.pathname} className="animate-rise">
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
            <Route path="/closing" element={<Closing />} />
            <Route path="/more" element={<More />} />
          </Routes>
        </div>
      </main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 items-end border-t border-slate-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        {tab(mobileNav('/'))}
        {tab(mobileNav('/parties'))}
        <div className="flex justify-center">
          <Link to="/sale" aria-label={t('newSale')} className="-mt-6 mb-2 grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/40 ring-4 ring-[#f5f7fb] transition active:scale-90">
            <Plus className="size-6" />
          </Link>
        </div>
        {tab(mobileNav('/items'))}
        {tab({ to: '/more', icon: LayoutGrid, key: 'more' })}
      </nav>

      <Toaster />
      <ConfirmHost />
    </div>
  )
}
