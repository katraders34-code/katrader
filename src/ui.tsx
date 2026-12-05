import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Inbox, LoaderCircle, Search, TriangleAlert, X } from 'lucide-react'

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-xs outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-100'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5 ${className}`}>{children}</div>
}

export const Spinner = ({ className = 'size-4' }: { className?: string }) => <LoaderCircle className={`animate-spin ${className}`} />

const variants = {
  primary: 'bg-brand-600 text-white shadow-sm shadow-brand-600/25 hover:bg-brand-700',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
  ghost: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50',
  danger: 'bg-rose-50 text-rose-700 hover:bg-rose-100',
  dangerSolid: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700',
  success: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-700',
}

/** Button: agar onClick koi async kaam kare to khud spinner dikhata hai aur dobara click rok deta hai */
export function Btn({ variant = 'primary', className = '', onClick, disabled, children, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])
  return (
    <button
      type="button"
      {...p}
      disabled={disabled || busy}
      onClick={e => {
        const r = onClick?.(e) as unknown
        if (r instanceof Promise) {
          setBusy(true)
          r.catch(err => { toast(String(err?.message ?? err), 'error') }).finally(() => { if (alive.current) setBusy(false) })
        }
      }}
      className={`inline-flex select-none items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${variants[variant]} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

const tones = {
  slate: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
  red: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15',
  amber: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15',
  blue: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/15',
}
export type Tone = keyof typeof tones

export function Badge({ tone = 'slate', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Inbox className="size-6" /></span>
      <p className="max-w-xs text-sm text-slate-500">{text}</p>
    </div>
  )
}

export function Chips<T extends string>({ value, onChange, options }:
  { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
            value === o.value ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
          }`}
        >
          {o.label}
          {o.count !== undefined && <span className={`ml-1.5 rounded-full px-1.5 py-px text-xs ${value === o.value ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      <input className={inputCls + ' pl-9 pr-9'} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
      {value && (
        <button type="button" aria-label="Clear" onClick={() => onChange('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100">
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="no-print fixed inset-0 z-50 flex animate-fade items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full animate-sheet overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:animate-pop sm:rounded-3xl"
        onMouseDown={e => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 active:scale-90">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Search wala dropdown: party ya item chunne ke liye */
export function Picker<T extends { id: string; name: string }>({ options, onPick, placeholder, render, autoFocus }: {
  options: T[]
  onPick: (o: T) => void
  placeholder: string
  render?: (o: T) => ReactNode
  autoFocus?: boolean
}) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (s ? options.filter(o => o.name.toLowerCase().includes(s)) : options).slice(0, 40)
  }, [q, options])

  useEffect(() => {
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const pick = (o: T) => { onPick(o); setQ(''); setOpen(false); setHi(0) }

  return (
    <div className="relative" ref={box}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      <input
        className={inputCls + ' pl-9'}
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={e => { setQ(e.target.value); setOpen(true); setHi(0) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, list.length - 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)) }
          else if (e.key === 'Enter' && list[hi]) { e.preventDefault(); pick(list[hi]) }
          else if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && list.length > 0 && (
        <div className="absolute z-30 mt-1.5 max-h-72 w-full animate-pop overflow-y-auto rounded-xl bg-white p-1 shadow-xl ring-1 ring-slate-900/10">
          {list.map((o, i) => (
            <button
              key={o.id}
              type="button"
              onMouseEnter={() => setHi(i)}
              onClick={() => pick(o)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${i === hi ? 'bg-brand-50' : ''}`}
            >
              {render ? render(o) : o.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Toast: har kaam ke baad chhota sa paigham ----------

interface ToastItem { id: number; text: string; kind: 'success' | 'error' }
let toasts: ToastItem[] = []
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function toast(text: string, kind: ToastItem['kind'] = 'success') {
  const id = Date.now() + Math.random()
  toasts = [...toasts, { id, text, kind }]
  emit()
  setTimeout(() => { toasts = toasts.filter(x => x.id !== id); emit() }, kind === 'error' ? 5000 : 2600)
}

export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts)
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-auto lg:left-auto lg:right-6 lg:top-16 lg:items-end" role="status" aria-live="polite">
      {list.map(x => (
        <div key={x.id} className="pointer-events-auto flex max-w-sm animate-toast items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl">
          {x.kind === 'success' ? <CircleCheck className="size-5 shrink-0 text-emerald-400" /> : <CircleAlert className="size-5 shrink-0 text-rose-400" />}
          {x.text}
        </div>
      ))}
    </div>
  )
}

// ---------- Confirm: browser ke popup ki jagah apna dialog ----------

interface Ask { title: string; text?: string; yes: string; no: string; danger?: boolean; resolve: (ok: boolean) => void }
let ask: Ask | null = null

export function confirmDialog(o: Omit<Ask, 'resolve'>) {
  return new Promise<boolean>(resolve => { ask = { ...o, resolve }; emit() })
}

export function ConfirmHost() {
  const a = useSyncExternalStore(subscribe, () => ask)
  if (!a) return null
  const done = (ok: boolean) => { ask = null; emit(); a.resolve(ok) }
  return (
    <div className="no-print fixed inset-0 z-[60] flex animate-fade items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onMouseDown={() => done(false)}>
      <div role="alertdialog" aria-modal="true" aria-label={a.title} className="w-full max-w-sm animate-pop rounded-3xl bg-white p-6 shadow-2xl" onMouseDown={e => e.stopPropagation()}>
        <span className={`grid size-12 place-items-center rounded-2xl ${a.danger ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-600'}`}><TriangleAlert className="size-6" /></span>
        <h2 className="mt-4 text-lg font-bold tracking-tight">{a.title}</h2>
        {a.text && <p className="mt-1.5 text-sm text-slate-600">{a.text}</p>}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Btn variant="ghost" onClick={() => done(false)}>{a.no}</Btn>
          <Btn variant={a.danger ? 'dangerSolid' : 'primary'} onClick={() => done(true)} autoFocus>{a.yes}</Btn>
        </div>
      </div>
    </div>
  )
}
