import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addTxn, CASH_ID, db, type Account, type Item, type Party } from './db'
import { catLabel, useT } from './i18n'
import { money, today, uid } from './lib'
import { Btn, Field, inputCls, Modal, Picker, toast } from './ui'

const n = (s: string) => Number(s) || 0

export const useAccounts = () => useLiveQuery(() => db.accounts.toArray()) ?? []

/** Cash in hand ya bank account chunne ke liye */
export function AccountSelect({ value, onChange, exclude }: { value: string; onChange: (id: string) => void; exclude?: string }) {
  const accounts = useAccounts()
  return (
    <select className={inputCls} value={value} onChange={e => onChange(e.target.value)}>
      {accounts.filter(a => a.id !== exclude).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  )
}

export function PartyForm({ party, onClose }: { party?: Party; onClose: () => void }) {
  const t = useT()
  const [f, setF] = useState({
    name: party?.name ?? '', type: party?.type ?? 'customer', phone: party?.phone ?? '', area: party?.area ?? '',
    creditLimit: String(party?.creditLimit || ''), opening: '', openingSide: 'receive',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const base = { name: f.name.trim(), type: f.type as Party['type'], phone: f.phone.trim(), area: f.area.trim(), creditLimit: n(f.creditLimit), updatedAt: Date.now() }
    if (party) await db.parties.update(party.id, base)
    else {
      const opening = n(f.opening) * (f.openingSide === 'receive' ? 1 : -1)
      await db.parties.add({ ...base, id: uid(), balance: opening, opening })
    }
    toast(t('saved'))
    onClose()
  }
  return (
    <Modal title={party ? t('editParty') : t('addParty')} onClose={onClose}>
      <div className="space-y-3">
        <Field label={t('name')}><input className={inputCls} value={f.name} onChange={set('name')} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('type')}>
            <select className={inputCls} value={f.type} onChange={set('type')}>
              <option value="customer">{t('customer')}</option>
              <option value="supplier">{t('supplier')}</option>
            </select>
          </Field>
          <Field label={t('phone')}><input className={inputCls} value={f.phone} onChange={set('phone')} placeholder="03xx-xxxxxxx" inputMode="tel" /></Field>
          <Field label={t('area')}><input className={inputCls} value={f.area} onChange={set('area')} /></Field>
          <Field label={t('creditLimit')}><input className={inputCls} type="number" value={f.creditLimit} onChange={set('creditLimit')} placeholder="0" /></Field>
        </div>
        {!party && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('openingBalance')}><input className={inputCls} type="number" value={f.opening} onChange={set('opening')} placeholder="0" /></Field>
            <Field label=" ">
              <select className={inputCls} value={f.openingSide} onChange={set('openingSide')}>
                <option value="receive">{t('toReceive')}</option>
                <option value="pay">{t('toPay')}</option>
              </select>
            </Field>
          </div>
        )}
        <Btn className="w-full" disabled={!f.name.trim()} onClick={save}>{t('save')}</Btn>
      </div>
    </Modal>
  )
}

export function ItemForm({ item, onClose }: { item?: Item; onClose: () => void }) {
  const t = useT()
  const [f, setF] = useState({
    name: item?.name ?? '', brand: item?.brand ?? '', salePrice: String(item?.salePrice ?? ''), purchasePrice: String(item?.purchasePrice ?? ''),
    stock: String(item?.stock ?? ''), minStock: String(item?.minStock ?? 3), expiry: item?.expiry ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    const row = { name: f.name.trim(), brand: f.brand.trim() || 'Other', salePrice: n(f.salePrice), purchasePrice: n(f.purchasePrice),
      stock: n(f.stock), minStock: n(f.minStock), expiry: f.expiry, updatedAt: Date.now() }
    if (item) await db.items.update(item.id, row)
    else await db.items.add({ ...row, id: uid() })
    toast(t('saved'))
    onClose()
  }
  const loss = n(f.salePrice) > 0 && n(f.salePrice) < n(f.purchasePrice)
  return (
    <Modal title={item ? t('editItem') : t('addItem')} onClose={onClose}>
      <div className="space-y-3">
        <Field label={t('itemName')}><input className={inputCls} value={f.name} onChange={set('name')} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('brand')}><input className={inputCls} value={f.brand} onChange={set('brand')} /></Field>
          <Field label={t('expiry')}><input className={inputCls} type="date" value={f.expiry} onChange={set('expiry')} /></Field>
          <Field label={t('purchasePrice')}><input className={inputCls} type="number" value={f.purchasePrice} onChange={set('purchasePrice')} /></Field>
          <Field label={t('salePrice')}><input className={inputCls} type="number" value={f.salePrice} onChange={set('salePrice')} /></Field>
          <Field label={t('stockQty')}><input className={inputCls} type="number" value={f.stock} onChange={set('stock')} /></Field>
          <Field label={t('minStock')}><input className={inputCls} type="number" value={f.minStock} onChange={set('minStock')} /></Field>
        </div>
        {loss && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{t('warnBelowCost')}</p>}
        <Btn className="w-full" disabled={!f.name.trim()} onClick={save}>{t('save')}</Btn>
      </div>
    </Modal>
  )
}

/** Wasooli (payment_in) ya adaigi (payment_out) */
export function PaymentForm({ mode, party, parties, onClose }:
  { mode: 'payment_in' | 'payment_out'; party?: Party; parties?: Party[]; onClose: () => void }) {
  const t = useT()
  const [sel, setSel] = useState<Party | undefined>(party)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [accountId, setAccountId] = useState(CASH_ID)
  const [note, setNote] = useState('')
  const save = async () => {
    await addTxn({ type: mode, partyId: sel!.id, date, total: n(amount), paid: n(amount), discount: 0, accountId, note })
    toast(t('saved'))
    onClose()
  }
  const due = sel ? (mode === 'payment_in' ? sel.balance : -sel.balance) : 0
  return (
    <Modal title={mode === 'payment_in' ? t('receivePayment') : t('makePayment')} onClose={onClose}>
      <div className="space-y-3">
        {sel ? (
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
            <div>
              <div className="text-sm font-semibold">{sel.name}</div>
              <div className="text-xs text-slate-500">{t('balance')}: {money(Math.abs(sel.balance))} {sel.balance > 0 ? t('toReceive') : sel.balance < 0 ? t('toPay') : ''}</div>
            </div>
            {!party && <button type="button" className="text-xs font-semibold text-brand-600" onClick={() => setSel(undefined)}>{t('change')}</button>}
          </div>
        ) : (
          <Picker options={parties ?? []} onPick={setSel} placeholder={t('searchParty')} autoFocus
            render={p => <span className="flex justify-between gap-2"><span>{p.name}</span><span className="num text-xs text-slate-500">{money(p.balance)}</span></span>} />
        )}
        <Field label={t('amount')}>
          <input className={inputCls + ' text-lg font-bold'} type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" />
        </Field>
        {due > 0 && <button type="button" className="text-xs font-semibold text-brand-600" onClick={() => setAmount(String(due))}>{t('fullAmount')}: {money(due)}</button>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('date')}><input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
          <Field label={mode === 'payment_in' ? t('depositTo') : t('paidFrom')}><AccountSelect value={accountId} onChange={setAccountId} /></Field>
        </div>
        <Field label={t('note')}><input className={inputCls} value={note} onChange={e => setNote(e.target.value)} /></Field>
        <Btn className="w-full" variant={mode === 'payment_in' ? 'success' : 'primary'} disabled={!sel || n(amount) <= 0} onClick={save}>{t('save')}</Btn>
      </div>
    </Modal>
  )
}

export const EXPENSE_CATS = ['rent', 'salary', 'transport', 'bills', 'packing', 'food', 'mobile', 'repair', 'commission', 'bank', 'zakat', 'home', 'other']

export function ExpenseForm({ onClose }: { onClose: () => void }) {
  const t = useT()
  // Pehle se istemal hui apni categories bhi list mein aayengi
  const used = useLiveQuery(async () => [...new Set((await db.txns.where('type').equals('expense').toArray()).map(x => x.category ?? 'other'))]) ?? []
  const custom = used.filter(c => !EXPENSE_CATS.includes(c))
  const [cat, setCat] = useState('rent')
  const [newCat, setNewCat] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [accountId, setAccountId] = useState(CASH_ID)
  const [note, setNote] = useState('')
  const category = cat === '__new' ? newCat.trim() : cat
  const save = async () => {
    await addTxn({ type: 'expense', category, date, total: n(amount), paid: n(amount), discount: 0, accountId, note })
    toast(t('saved'))
    onClose()
  }
  return (
    <Modal title={t('addExpense')} onClose={onClose}>
      <div className="space-y-3">
        <Field label={t('category')}>
          <select className={inputCls} value={cat} onChange={e => setCat(e.target.value)}>
            {[...EXPENSE_CATS, ...custom].map(c => <option key={c} value={c}>{catLabel(t, c)}</option>)}
            <option value="__new">+ {t('newCategory')}</option>
          </select>
        </Field>
        {cat === '__new' && <Field label={t('newCategory')}><input className={inputCls} value={newCat} onChange={e => setNewCat(e.target.value)} autoFocus /></Field>}
        <Field label={t('amount')}>
          <input className={inputCls + ' text-lg font-bold'} type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('date')}><input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
          <Field label={t('paidFrom')}><AccountSelect value={accountId} onChange={setAccountId} /></Field>
        </div>
        <Field label={t('note')}><input className={inputCls} value={note} onChange={e => setNote(e.target.value)} /></Field>
        <Btn className="w-full" disabled={n(amount) <= 0 || !category} onClick={save}>{t('save')}</Btn>
      </div>
    </Modal>
  )
}

export function AccountForm({ account, onClose }: { account?: Account; onClose: () => void }) {
  const t = useT()
  const [name, setName] = useState(account?.name ?? '')
  const [kind, setKind] = useState<Account['kind']>(account?.kind ?? 'bank')
  const [opening, setOpening] = useState(String(account?.opening || ''))
  const save = async () => {
    const row = { name: name.trim(), kind, opening: n(opening), updatedAt: Date.now() }
    if (account) await db.accounts.update(account.id, row)
    else await db.accounts.add({ ...row, id: uid() })
    toast(t('saved'))
    onClose()
  }
  return (
    <Modal title={account ? t('editAccount') : t('addAccount')} onClose={onClose}>
      <div className="space-y-3">
        <Field label={t('accountName')}><input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Meezan Bank" autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('type')}>
            <select className={inputCls} value={kind} onChange={e => setKind(e.target.value as Account['kind'])}>
              <option value="cash">{t('kind_cash')}</option>
              <option value="bank">{t('kind_bank')}</option>
              <option value="wallet">{t('kind_wallet')}</option>
              <option value="cheque">{t('kind_cheque')}</option>
            </select>
          </Field>
          <Field label={t('openingBalance')}><input className={inputCls} type="number" value={opening} onChange={e => setOpening(e.target.value)} placeholder="0" /></Field>
        </div>
        <Btn className="w-full" disabled={!name.trim()} onClick={save}>{t('save')}</Btn>
      </div>
    </Modal>
  )
}

/** Cash bank mein jama karna ya bank se nikalna */
export function TransferForm({ onClose }: { onClose: () => void }) {
  const t = useT()
  const accounts = useAccounts()
  const [from, setFrom] = useState(CASH_ID)
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const toId = to && to !== from ? to : accounts.find(a => a.id !== from)?.id ?? ''
  const save = async () => {
    await addTxn({ type: 'transfer', accountId: from, toAccountId: toId, date, total: n(amount), paid: n(amount), discount: 0, note })
    toast(t('saved'))
    onClose()
  }
  return (
    <Modal title={t('transfer')} onClose={onClose}>
      {accounts.length < 2 ? <p className="text-sm text-slate-600">{t('needTwoAccounts')}</p> : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('from')}><AccountSelect value={from} onChange={setFrom} /></Field>
            <Field label={t('to')}><AccountSelect value={toId} onChange={setTo} exclude={from} /></Field>
          </div>
          <Field label={t('amount')}>
            <input className={inputCls + ' text-lg font-bold'} type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" autoFocus />
          </Field>
          <Field label={t('date')}><input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
          <Field label={t('note')}><input className={inputCls} value={note} onChange={e => setNote(e.target.value)} /></Field>
          <Btn className="w-full" disabled={n(amount) <= 0 || !toId} onClick={save}>{t('save')}</Btn>
        </div>
      )}
    </Modal>
  )
}
