import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { belowCost, db, itemStatus, margin, type Item } from '../db'
import { ItemForm } from '../forms'
import { useT } from '../i18n'
import { fmtDate, money, num } from '../lib'
import { Badge, Btn, Card, Chips, Empty, inputCls, PageHead, SearchBox, type Tone } from '../ui'

type F = 'all' | 'in' | 'low' | 'out' | 'negative' | 'loss' | 'expiry'

export default function Items() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const f = (params.get('f') as F) || 'all'
  const [q, setQ] = useState('')
  const [brand, setBrand] = useState('')
  const [edit, setEdit] = useState<Item | 'new' | null>(null)
  const items = useLiveQuery(async () => (await db.items.toArray()).sort((a, b) => a.name.localeCompare(b.name))) ?? []

  const brands = useMemo(() => [...new Set(items.map(i => i.brand))].sort(), [items])
  const soon = new Date(); soon.setMonth(soon.getMonth() + 6)
  const test: Record<F, (i: Item) => boolean> = {
    all: () => true, in: i => i.stock > 0, low: i => itemStatus(i) === 'low', out: i => itemStatus(i) === 'out',
    negative: i => itemStatus(i) === 'negative', loss: belowCost, expiry: i => !!i.expiry && i.stock > 0 && new Date(i.expiry) <= soon,
  }
  const list = items.filter(test[f]).filter(i => (!brand || i.brand === brand) && i.name.toLowerCase().includes(q.trim().toLowerCase()))
  const value = list.reduce((s, i) => s + Math.max(i.stock, 0) * i.purchasePrice, 0)
  const qty = list.reduce((s, i) => s + Math.max(i.stock, 0), 0)
  const statusBadge: Record<string, { tone: Tone; key: 'ok' | 'lowStock' | 'outOfStock' | 'negativeStock' }> = {
    ok: { tone: 'green', key: 'ok' }, low: { tone: 'amber', key: 'lowStock' }, out: { tone: 'slate', key: 'outOfStock' }, negative: { tone: 'red', key: 'negativeStock' },
  }

  return (
    <div>
      <PageHead title={t('stock')} sub={`${num(qty)} ${t('pcs')} · ${money(value)} ${t('atCost')}`}>
        <Btn onClick={() => setEdit('new')}><Plus className="size-4" />{t('addItem')}</Btn>
      </PageHead>

      <div className="mb-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <SearchBox value={q} onChange={setQ} placeholder={t('searchItem')} />
          <select className={inputCls} value={brand} onChange={e => setBrand(e.target.value)} aria-label={t('brand')}>
            <option value="">{t('allBrands')}</option>
            {brands.map(b => <option key={b}>{b}</option>)}
          </select>
        </div>
        <Chips<F> value={f} onChange={v => setParams(v === 'all' ? {} : { f: v }, { replace: true })} options={[
          { value: 'all', label: t('all'), count: items.length },
          { value: 'in', label: t('inStock'), count: items.filter(test.in).length },
          { value: 'low', label: t('lowStock'), count: items.filter(test.low).length },
          { value: 'out', label: t('outOfStock'), count: items.filter(test.out).length },
          { value: 'negative', label: t('negativeStock'), count: items.filter(test.negative).length },
          { value: 'loss', label: t('belowCost'), count: items.filter(test.loss).length },
          { value: 'expiry', label: t('expiringSoon'), count: items.filter(test.expiry).length },
        ]} />
      </div>

      <Card className="overflow-hidden">
        {list.length === 0 ? <Empty text={t('nothingHere')} /> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                <th className="px-4 py-2.5 font-semibold">{t('item')}</th>
                <th className="hidden px-3 py-2.5 text-right font-semibold md:table-cell">{t('purchasePrice')}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t('salePrice')}</th>
                <th className="hidden px-3 py-2.5 text-right font-semibold sm:table-cell">{t('margin')}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t('stock')}</th>
                <th className="hidden px-4 py-2.5 text-right font-semibold md:table-cell">{t('value')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map(i => {
                const s = statusBadge[itemStatus(i)]
                const m = margin(i)
                return (
                  <tr key={i.id} onClick={() => setEdit(i)} className="cursor-pointer hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold">{i.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{i.brand}</span>
                        {s.key !== 'ok' && <Badge tone={s.tone}>{t(s.key)}</Badge>}
                        {belowCost(i) && <Badge tone="red">{t('belowCost')}</Badge>}
                        {i.expiry && <Badge tone={new Date(i.expiry) <= soon ? 'amber' : 'slate'}>{t('expiry')}: {fmtDate(i.expiry)}</Badge>}
                      </div>
                    </td>
                    <td className="num hidden px-3 py-3 text-right text-slate-600 md:table-cell">{num(i.purchasePrice)}</td>
                    <td className="num px-3 py-3 text-right font-semibold">{num(i.salePrice)}</td>
                    <td className={`num hidden px-3 py-3 text-right font-semibold sm:table-cell ${m < 0 ? 'text-rose-600' : m < 8 ? 'text-amber-600' : 'text-emerald-600'}`}>{m.toFixed(1)}%</td>
                    <td className={`num px-3 py-3 text-right font-extrabold ${i.stock < 0 ? 'text-rose-600' : i.stock === 0 ? 'text-slate-400' : ''}`}>{num(i.stock)}</td>
                    <td className="num hidden px-4 py-3 text-right text-slate-600 md:table-cell">{money(Math.max(i.stock, 0) * i.purchasePrice)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
      {edit && <ItemForm item={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
