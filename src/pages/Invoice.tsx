import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Minus, Plus, Trash2, TriangleAlert, UserPlus, X } from 'lucide-react'
import { addTxn, CASH_ID, db, discountFor, getClosedOn, isOrder, netRate, lineCost, lineTotal, type Item, type Line, type Party } from '../db'
import { AccountSelect, PartyForm } from '../forms'
import { useT, type Key } from '../i18n'
import { money, num, today } from '../lib'
import { Badge, Btn, Card, Empty, Field, inputCls, PageHead, Picker, toast } from '../ui'

type BillType = 'sale' | 'purchase' | 'sale_return' | 'purchase_return' | 'estimate' | 'sale_order' | 'purchase_order'
const TEXT: Record<BillType, { title: Key; sub: Key; paid: Key; save: Key }> = {
  sale: { title: 'newSale', sub: 'saleSub', paid: 'received', save: 'saveSale' },
  purchase: { title: 'newPurchase', sub: 'purchaseSub', paid: 'paidNow', save: 'savePurchase' },
  sale_return: { title: 'sale_return', sub: 'saleReturnSub', paid: 'refundedNow', save: 'saveReturn' },
  purchase_return: { title: 'purchase_return', sub: 'purchaseReturnSub', paid: 'receivedBack', save: 'saveReturn' },
  estimate: { title: 'estimate', sub: 'estimateSub', paid: 'received', save: 'save' },
  sale_order: { title: 'sale_order', sub: 'saleOrderSub', paid: 'received', save: 'save' },
  purchase_order: { title: 'purchase_order', sub: 'purchaseOrderSub', paid: 'paidNow', save: 'save' },
}

export default function Invoice({ type }: { type: BillType }) {
  const t = useT()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const sale = type === 'sale'
  /** Customer wali side (sale, sale return): sale rate lagta hai */
  const cust = type === 'sale' || type === 'sale_return' || type === 'estimate' || type === 'sale_order'
  /** Estimate/order: paisa aur stock nahi hilta */
  const order = isOrder(type)
  const fromId = params.get('from') ?? ''
  /** Maal dukaan se bahar ja raha hai */
  const stockOut = type === 'sale' || type === 'purchase_return'
  /** Party ka lena barhta hai (+1) ya kam hota hai (-1) */
  const balSign = type === 'sale' || type === 'purchase_return' ? 1 : -1
  const text = TEXT[type]
  const parties = useLiveQuery(async () => (await db.parties.toArray()).sort((a, b) => a.name.localeCompare(b.name))) ?? []
  const items = useLiveQuery(async () => (await db.items.toArray()).sort((a, b) => a.name.localeCompare(b.name))) ?? []

  const [partyId, setPartyId] = useState(params.get('party') ?? '')
  const [date, setDate] = useState(today())
  const [lines, setLines] = useState<Line[]>([])
  const [discount, setDiscount] = useState('')
  const [paid, setPaid] = useState('')
  const [accountId, setAccountId] = useState(CASH_ID)
  const [note, setNote] = useState('')
  const [addParty, setAddParty] = useState(false)
  const [saving, setSaving] = useState(false)
  const closedOn = useLiveQuery(getClosedOn) ?? ''
  const locked = !!closedOn && date <= closedOn

  // Estimate ya order se bill banana: party aur items pehle se bhar do
  useEffect(() => {
    if (!fromId) return
    db.txns.get(fromId).then(src => {
      if (!src) return
      setPartyId(src.partyId ?? '')
      setLines(src.lines ?? [])
      setDiscount(src.discount ? String(src.discount) : '')
    })
  }, [fromId])

  const party = parties.find(p => p.id === partyId)
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  // Sale mein customers pehle, purchase mein suppliers pehle
  const partyOptions = useMemo(
    () => [...parties].sort((a, b) => Number(a.type !== (cust ? 'customer' : 'supplier')) - Number(b.type !== (cust ? 'customer' : 'supplier'))),
    [parties, cust],
  )

  const sub = lineTotal(lines)
  const disc = Math.min(Number(discount) || 0, sub)
  const total = sub - disc
  const paidAmt = order ? 0 : Math.min(Number(paid) || 0, total)
  const due = total - paidAmt
  const newBalance = (party?.balance ?? 0) + balSign * due
  const profit = total - lineCost(lines)
  const overLimit = sale && party && party.creditLimit > 0 && newBalance > party.creditLimit

  /** Supplier wali line: company rate (TP) par distributor ki discount */
  const supplierLine = (it: Item, p: Party | undefined): Line => {
    const mrp = it.mrp ?? 0
    const disc = discountFor(p, it.brand)
    return { itemId: it.id, name: it.name, qty: 1, rate: mrp && disc ? netRate(mrp, disc) : it.purchasePrice, cost: it.purchasePrice, mrp, disc }
  }
  const addItem = (it: Item) =>
    setLines(ls => {
      const i = ls.findIndex(l => l.itemId === it.id)
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l))
      return [...ls, cust ? { itemId: it.id, name: it.name, qty: 1, rate: it.salePrice, cost: it.purchasePrice } : supplierLine(it, party)]
    })
  const patch = (i: number, p: Partial<Line>) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, ...p } : l)))
  // Distributor badla to us ki discount ke hisaab se rate dobara lagao
  const pickParty = (p: Party) => {
    setPartyId(p.id)
    if (cust) return
    setLines(ls => ls.map(l => {
      const it = byId.get(l.itemId)
      if (!it || !l.mrp) return l
      const disc = discountFor(p, it.brand)
      return { ...l, disc, rate: disc ? netRate(l.mrp, disc) : l.rate }
    }))
  }
  const setMrp = (i: number, l: Line, mrp: number) => patch(i, { mrp, rate: l.disc ? netRate(mrp, l.disc) : l.rate })
  const setDisc = (i: number, l: Line, d: number) => { const disc = Math.min(100, Math.max(0, d)); patch(i, { disc, rate: l.mrp ? netRate(l.mrp, disc) : l.rate }) }
  const setRate = (i: number, l: Line, rate: number) =>
    patch(i, { rate, ...(!cust && l.mrp ? { disc: Math.round((1 - rate / l.mrp) * 10000) / 100 } : {}) })
  /** Kisi doosre distributor ki is company par zyada discount */
  const suppliers = useMemo(() => parties.filter(p => p.type === 'supplier' && p.discounts && Object.keys(p.discounts).length), [parties])
  const betterAt = (it: Item | undefined, cur: number) => {
    if (cust || !it) return undefined
    let best: { p: Party; d: number } | undefined
    for (const p of suppliers) {
      if (p.id === partyId) continue
      const d = discountFor(p, it.brand)
      if (d > cur && (!best || d > best.d)) best = { p, d }
    }
    return best
  }

  const save = async () => {
    setSaving(true)
    const id = await addTxn({
      type, partyId, date, discount: disc, total, paid: paidAmt, accountId, note,
      lines: lines.filter(l => l.qty > 0).map(l => (cust ? l : { ...l, cost: l.rate })),
    })
    if (fromId && !order) await db.txns.update(fromId, { converted: (await db.txns.get(id))?.no, updatedAt: Date.now() })
    toast(t('saved'))
    nav(`/txn/${id}`)
  }
  const trySave = () => save().catch(e => { setSaving(false); throw e })

  return (
    <div>
      <PageHead title={t(text.title)} sub={t(text.sub)} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
              <Field label={cust ? t('customer') : t('supplier')}>
                {party ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{party.name}</div>
                      <div className="text-xs text-slate-600">
                        {t('prevBalance')}: <b className="num">{money(Math.abs(party.balance))}</b> {party.balance > 0 ? t('toReceive') : party.balance < 0 ? t('toPay') : ''}
                      </div>
                    </div>
                    <button type="button" aria-label={t('change')} onClick={() => setPartyId('')} className="rounded-full p-1.5 text-slate-500 hover:bg-white"><X className="size-4" /></button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Picker options={partyOptions} onPick={pickParty} placeholder={t('searchParty')}
                        render={p => (
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate">{p.name}</span>
                            {p.balance !== 0 && <span className={`num shrink-0 text-xs font-semibold ${p.balance > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{money(Math.abs(p.balance))}</span>}
                          </span>
                        )} />
                    </div>
                    <Btn variant="ghost" aria-label={t('addParty')} onClick={() => setAddParty(true)} className="px-3"><UserPlus className="size-4" /></Btn>
                  </div>
                )}
              </Field>
              <Field label={t('date')}><input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
            </div>
          </Card>

          <Card>
            <div className="p-4">
              <Picker options={items} onPick={addItem} placeholder={t('searchItem')}
                render={i => (
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0"><span className="block truncate font-medium">{i.name}</span><span className="text-xs text-slate-500">{i.brand}</span></span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-sm font-bold">{money(cust ? i.salePrice : i.purchasePrice)}</span>
                      <span className={`text-xs ${i.stock <= 0 ? 'text-rose-600' : 'text-slate-500'}`}>{t('stock')}: {num(i.stock)}</span>
                    </span>
                  </span>
                )} />
            </div>
            {lines.length === 0 ? <Empty text={t('addItemsHint')} /> : (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {lines.map((l, i) => {
                  const it = byId.get(l.itemId)
                  const short = stockOut && it && l.qty > it.stock
                  const loss = sale && l.rate < l.cost
                  const better = betterAt(it, l.disc ?? 0)
                  return (
                    <div key={l.itemId} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold">{l.name}</div>
                          <div className="mt-0.5 flex flex-wrap gap-1.5">
                            {it && <Badge tone={short ? 'red' : 'slate'}>{t('stock')}: {num(it.stock)}</Badge>}
                            {cust && <Badge>{t('cost')}: {num(l.cost)}</Badge>}
                            {loss && <Badge tone="red">{t('belowCost')}</Badge>}
                            {!cust && !!l.disc && <Badge tone="green">{l.disc}% {t('discApplied')}</Badge>}
                            {better && <Badge tone="amber">{t('betterRate')}: {better.p.name} {better.d}%</Badge>}
                          </div>
                        </div>
                        <button type="button" aria-label={t('remove')} onClick={() => setLines(ls => ls.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="size-4" /></button>
                      </div>
                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="flex items-center rounded-xl border border-slate-200">
                          <button type="button" aria-label="-" className="p-2.5 text-slate-500" onClick={() => patch(i, { qty: Math.max(1, l.qty - 1) })}><Minus className="size-4" /></button>
                          <input aria-label={t('qty')} className="num w-14 border-0 bg-transparent text-center text-sm font-bold outline-none" type="number" value={l.qty || ''} onFocus={e => e.target.select()} onChange={e => patch(i, { qty: Number(e.target.value) || 0 })} />
                          <button type="button" aria-label="+" className="p-2.5 text-slate-500" onClick={() => patch(i, { qty: l.qty + 1 })}><Plus className="size-4" /></button>
                        </div>
                        <span className="text-slate-400">×</span>
                        <div className="w-28 shrink-0">
                          <input aria-label={t('rate')} className={`${inputCls} num font-semibold ${loss ? 'border-rose-300 bg-rose-50' : ''}`} type="number" value={l.rate || ''} onFocus={e => e.target.select()} onChange={e => setRate(i, l, Number(e.target.value) || 0)} />
                        </div>
                        <div className="num ml-auto whitespace-nowrap text-sm font-extrabold">{money(l.qty * l.rate)}</div>
                      </div>
                      {!cust && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <label className="flex items-center gap-1.5">{t('companyRate')}
                            <span className="w-24"><input aria-label={t('companyRate')} className={inputCls + ' num py-1.5 text-xs'} type="number" value={l.mrp || ''} placeholder="0" onFocus={e => e.target.select()} onChange={e => setMrp(i, l, Math.max(0, Number(e.target.value) || 0))} /></span>
                          </label>
                          <span>−</span>
                          <label className="flex items-center gap-1.5">
                            <span className="w-16"><input aria-label={t('discPct')} className={inputCls + ' num py-1.5 text-xs'} type="number" min={0} max={100} value={l.disc || ''} placeholder="0" onFocus={e => e.target.select()} onChange={e => setDisc(i, l, Number(e.target.value) || 0)} /></span>%
                          </label>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        <Card className="h-fit p-4 lg:sticky lg:top-8">
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">{t('subtotal')} ({lines.reduce((s, l) => s + l.qty, 0)} {t('pcs')})</span><span className="num font-semibold">{money(sub)}</span></div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">{t('discount')}</span>
              <input aria-label={t('discount')} className={inputCls + ' num w-28 py-1.5 text-right'} type="number" value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0" />
            </div>
            <div className="flex items-baseline justify-between border-t border-dashed border-slate-200 pt-3">
              <span className="font-bold">{t('total')}</span><span className="num text-2xl font-extrabold tracking-tight text-brand-700">{money(total)}</span>
            </div>
          </div>

          {!order && <div className="mt-4 space-y-3 rounded-2xl bg-slate-50 p-3">
            <Field label={t(text.paid)}>
              <input className={inputCls + ' num text-base font-bold'} type="number" value={paid} onChange={e => setPaid(e.target.value)} placeholder="0" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Btn variant={paidAmt === 0 ? 'primary' : 'ghost'} className="py-2" onClick={() => setPaid('')}>{t('fullCredit')}</Btn>
              <Btn variant={total > 0 && paidAmt === total ? 'primary' : 'ghost'} className="py-2" onClick={() => setPaid(String(total))}>{t('fullPaid')}</Btn>
            </div>
            {paidAmt > 0 && <Field label={t('account')}><AccountSelect value={accountId} onChange={setAccountId} /></Field>}
          </div>}

          <div className="mt-4 space-y-1.5 text-sm">
            {!order && <div className="flex justify-between"><span className="text-slate-500">{t('thisBillDue')}</span><span className="num font-semibold">{money(due)}</span></div>}
            {order && <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">{t('orderNoEffect')}</p>}
            {party && !order && (
              <div className="flex justify-between">
                <span className="text-slate-500">{t('newBalance')}</span>
                <span className={`num font-bold ${newBalance > 0 ? 'text-emerald-600' : newBalance < 0 ? 'text-rose-600' : ''}`}>
                  {money(Math.abs(newBalance))} {newBalance > 0 ? t('toReceive') : newBalance < 0 ? t('toPay') : ''}
                </span>
              </div>
            )}
            {sale && lines.length > 0 && (
              <div className="flex justify-between"><span className="text-slate-500">{t('billProfit')}</span><span className={`num font-semibold ${profit < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{money(profit)}</span></div>
            )}
          </div>

          {overLimit && (
            <p className="mt-3 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              <TriangleAlert className="size-4 shrink-0" />{t('warnCreditLimit')} ({money(party.creditLimit)})
            </p>
          )}
          <input className={inputCls + ' mt-3'} value={note} onChange={e => setNote(e.target.value)} placeholder={t('note')} />
          <Btn className="mt-3 w-full py-3 text-base" disabled={!party || total <= 0 || saving || locked} onClick={trySave}>
            {t(text.save)}
          </Btn>
          {locked && <p className="mt-2 text-center text-xs font-medium text-rose-600">{t('locked')}: {closedOn}</p>}
          {!party && lines.length > 0 && <p className="mt-2 text-center text-xs text-slate-500">{t('pickPartyFirst')}</p>}
        </Card>
      </div>
      {addParty && <PartyForm onClose={() => setAddParty(false)} />}
    </div>
  )
}
