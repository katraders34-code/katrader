import Dexie, { type EntityTable } from 'dexie'
import seed from './data/seed.json'
import { uid } from './lib'

export interface Party {
  id: string
  name: string
  type: 'customer' | 'supplier'
  phone: string
  area: string
  creditLimit: number
  /** + = party ne hamein dena hai (receivable), - = hum ne party ko dena hai (payable) */
  balance: number
  opening: number
  internal?: boolean
  /** Sirf supplier/distributor: company (brand) -> discount %. '*' = baqi sab companies */
  discounts?: Record<string, number>
  updatedAt: number
}

export interface Item {
  id: string
  name: string
  brand: string
  salePrice: number
  purchasePrice: number
  /** Company ka rate (TP/list price), jis par distributor discount deta hai */
  mrp?: number
  stock: number
  minStock: number
  expiry: string
  updatedAt: number
}

/** Cash in hand, bank account ya JazzCash/Easypaisa wallet */
export interface Account {
  id: string
  name: string
  kind: 'cash' | 'bank' | 'wallet' | 'cheque'
  opening: number
  updatedAt: number
}

export interface Line {
  itemId: string; name: string; qty: number; rate: number; cost: number
  /** Purchase: company rate (TP) aur us par discount %; rate = mrp - disc% */
  mrp?: number; disc?: number
}

/** Distributor is company par kitni discount deta hai */
export const discountFor = (p: Party | undefined, brand: string) =>
  p?.discounts?.[brand] ?? p?.discounts?.['*'] ?? 0
export const netRate = (mrp: number, disc: number) => Math.round(mrp * (1 - disc / 100) * 100) / 100
export type TxnType =
  | 'sale' | 'purchase' | 'sale_return' | 'purchase_return'
  | 'payment_in' | 'payment_out' | 'expense' | 'transfer'
  | 'estimate' | 'sale_order' | 'purchase_order'
  /** Cash/bank balance ko asal ke mutabiq theek karna: izafa ya kami */
  | 'cash_add' | 'cash_reduce'
export const BILL_TYPES: TxnType[] = ['sale', 'purchase', 'sale_return', 'purchase_return']
export const isBill = (t: TxnType) => BILL_TYPES.includes(t)
/** Estimate aur orders: sirf kaghaz, stock/balance/cash par koi asar nahi */
export const ORDER_TYPES: TxnType[] = ['estimate', 'sale_order', 'purchase_order']
export const isOrder = (t: TxnType) => ORDER_TYPES.includes(t)

export interface Txn {
  id: string
  type: TxnType
  no: string
  date: string
  partyId?: string
  partyName?: string
  lines?: Line[]
  discount: number
  /** Purchase par tax/extra charge (total mein shamil) */
  tax?: number
  total: number
  /** Is entry mein jo raqam cash/bank se aayi ya gayi */
  paid: number
  accountId: string
  /** Sirf transfer ke liye: paisa kis account mein gaya */
  toAccountId?: string
  note: string
  category?: string
  /** Estimate/order jis bill mein badla us ka number */
  converted?: string
  updatedAt: number
}

/** Saal ki closing ka record (audit) */
export interface Closing {
  date: string
  doneAt: number
  sale: number
  profit: number
  expenses: number
  stockValue: number
  receivable: number
  payable: number
  cashBank: number
}
/** Chhoti settings: closedOn (is tareekh tak hisaab band), closings (purani closings) */
export interface Meta { key: string; value: unknown }

export const db = new Dexie('ka-traders') as Dexie & {
  parties: EntityTable<Party, 'id'>
  items: EntityTable<Item, 'id'>
  txns: EntityTable<Txn, 'id'>
  accounts: EntityTable<Account, 'id'>
  meta: EntityTable<Meta, 'key'>
}

export const CASH_ID = 'cash'
const defaultAccount = (): Account => ({ id: CASH_ID, name: 'Cash in Hand', kind: 'cash', opening: 0, updatedAt: Date.now() })

db.version(1).stores({
  parties: 'id, name, type, updatedAt',
  items: 'id, name, brand, updatedAt',
  txns: 'id, type, date, partyId, updatedAt',
})

db.version(2).stores({ accounts: 'id, updatedAt' }).upgrade(async tx => {
  await tx.table('accounts').put(defaultAccount())
  await tx.table('txns').toCollection().modify(t => { t.accountId = CASH_ID; delete t.method })
})

/** Vyapar backup (5 Dec 2026) se aaya hua data: scripts/vyapar_import.py */
db.version(3).stores({ meta: 'key' })

const seedRows = () => {
  const now = Date.now()
  return {
    parties: seed.parties.map(p => ({ ...p, type: p.type as Party['type'], updatedAt: now })) as Party[],
    items: seed.items.map(i => ({ ...i, updatedAt: now })) as Item[],
    accounts: seed.accounts.map(a => ({ ...a, kind: a.kind as Account['kind'], updatedAt: now })) as Account[],
    txns: seed.txns as Txn[],
  }
}
const loadSeed = (t: { parties: Dexie.Table; items: Dexie.Table; accounts: Dexie.Table; txns: Dexie.Table }) => {
  const rows = seedRows()
  return Promise.all([t.parties.bulkAdd(rows.parties), t.items.bulkAdd(rows.items), t.accounts.bulkAdd(rows.accounts), t.txns.bulkAdd(rows.txns)])
}

db.on('populate', tx => {
  loadSeed({ parties: tx.table('parties'), items: tx.table('items'), accounts: tx.table('accounts'), txns: tx.table('txns') })
})

const ALL = () => [db.parties, db.items, db.txns, db.accounts, db.meta]

export async function resetToSeed() {
  await db.transaction('rw', ALL(), async () => {
    await Promise.all(ALL().map(t => t.clear()))
    await loadSeed(db)
  })
}

/** Party balance par transaction ka asar (+ = lena barha) */
export const balanceEffect = (t: Txn) =>
  t.type === 'sale' || t.type === 'purchase_return' ? t.total - t.paid
  : t.type === 'purchase' || t.type === 'sale_return' ? -(t.total - t.paid)
  : t.type === 'payment_in' ? -t.total
  : t.type === 'payment_out' ? t.total
  : 0

/** Stock par asar: +1 maal aaya, -1 maal gaya */
export const stockDir = (type: TxnType) =>
  type === 'purchase' || type === 'sale_return' ? 1 : type === 'sale' || type === 'purchase_return' ? -1 : 0

/** Paisa aaya (+1) ya gaya (-1) */
export const cashDir = (type: TxnType) =>
  type === 'sale' || type === 'payment_in' || type === 'purchase_return' || type === 'cash_add' ? 1 : type === 'transfer' || isOrder(type) ? 0 : -1

/** Kisi ek account par transaction ka asar */
export const cashEffect = (t: Txn, accountId: string) =>
  t.type === 'transfer'
    ? (t.toAccountId === accountId ? t.total : 0) - (t.accountId === accountId ? t.total : 0)
    : t.accountId === accountId ? cashDir(t.type) * t.paid : 0

const PREFIX: Record<TxnType, string> = {
  sale: 'S', purchase: 'P', sale_return: 'SR', purchase_return: 'PR', payment_in: 'R', payment_out: 'V', expense: 'E', transfer: 'T',
  estimate: 'EST', sale_order: 'SO', purchase_order: 'PO', cash_add: 'ADJ', cash_reduce: 'ADJ',
}

/** Agla number: is qisam ka sab se bara number + 1 (Vyapar wale numbers ke baad se) */
async function nextNo(type: TxnType) {
  const p = PREFIX[type] + '-'
  const list = await db.txns.where('type').equals(type).toArray()
  // Vyapar mein purchase par supplier ka bill number (jaise 289435) laga hai: aise bade number shumar nahi
  const cap = list.length + 1000
  let max = 0
  for (const t of list) {
    const n = t.no.startsWith(p) ? Number(t.no.slice(p.length)) : NaN
    if (Number.isFinite(n) && n > max && n <= cap) max = n
  }
  return p + String(max + 1).padStart(4, '0')
}

async function applyEffects(t: Txn, sign: 1 | -1) {
  if (t.partyId) {
    const p = await db.parties.get(t.partyId)
    if (p) await db.parties.update(p.id, { balance: p.balance + sign * balanceEffect(t), updatedAt: Date.now() })
  }
  const dir = stockDir(t.type) * sign
  if (t.lines && dir) {
    // Purchase: tax/discount bhi maal ki qeemat mein shamil
    const sub = lineTotal(t.lines)
    const factor = t.type === 'purchase' && sub > 0 ? t.total / sub : 1
    for (const l of t.lines) {
      const it = await db.items.get(l.itemId)
      if (!it) continue
      const patch: Partial<Item> = { stock: it.stock + dir * l.qty, updatedAt: Date.now() }
      if (t.type === 'purchase') {
        patch.purchasePrice = averageCost(it, l.qty * sign, l.rate * factor)
        if (sign === 1 && l.mrp) patch.mrp = l.mrp
      }
      await db.items.update(it.id, patch)
    }
  }
}

/** Ausat khareed qeemat: purana stock purane rate par + naya maal naye rate par.
 * Alag alag discount (7% ya 20%) par aaya maal mil kar ek sahi qeemat banata hai, is liye munafa sahi rehta hai.
 * qty manfi = purchase delete ho rahi hai (asar wapas). */
export function averageCost(it: Item, qty: number, rate: number) {
  const old = Math.max(it.stock, 0)
  const next = old + qty
  if (qty > 0 && old === 0) return round2(rate)
  if (next <= 0) return it.purchasePrice
  const v = (old * it.purchasePrice + qty * rate) / next
  return v > 0 ? round2(v) : it.purchasePrice
}
const round2 = (n: number) => Math.round(n * 100) / 100

export type NewTxn = Omit<Txn, 'id' | 'no' | 'updatedAt' | 'partyName'>

/** Is tareekh tak (shamil) hisaab band hai; '' = koi closing nahi */
export const getClosedOn = async () => ((await db.meta.get('closedOn'))?.value as string | undefined) ?? ''
export const getClosings = async () => ((await db.meta.get('closings'))?.value as Closing[] | undefined) ?? []
async function assertOpen(date: string) {
  const closed = await getClosedOn()
  if (closed && date <= closed) throw new Error(`Hisaab ${closed} tak band (closed) hai. Is tareekh ki entry nahi ban sakti, na badal sakti hai.`)
}
export async function closeBooks(c: Closing) {
  await db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: 'closedOn', value: c.date })
    await db.meta.put({ key: 'closings', value: [...(await getClosings()), c] })
  })
}
export const reopenBooks = () => db.meta.put({ key: 'closedOn', value: '' })

export async function addTxn(input: NewTxn) {
  return db.transaction('rw', db.parties, db.items, db.txns, db.meta, async () => {
    await assertOpen(input.date)
    const party = input.partyId ? await db.parties.get(input.partyId) : undefined
    const t: Txn = { ...input, id: uid(), no: await nextNo(input.type), partyName: party?.name, updatedAt: Date.now() }
    await db.txns.add(t)
    await applyEffects(t, 1)
    return t.id
  })
}

export async function deleteTxn(id: string) {
  return db.transaction('rw', db.parties, db.items, db.txns, db.meta, async () => {
    const t = await db.txns.get(id)
    if (!t) return
    await assertOpen(t.date)
    await applyEffects(t, -1)
    await db.txns.delete(id)
  })
}

export const lineTotal = (lines: Line[]) => lines.reduce((s, l) => s + l.qty * l.rate, 0)
export const lineCost = (lines: Line[]) => lines.reduce((s, l) => s + l.qty * l.cost, 0)

/** Sale ka munafa; sale return munafa wapas le jata hai */
export const profitOf = (t: Txn) =>
  t.type === 'sale' ? t.total - lineCost(t.lines ?? [])
  : t.type === 'sale_return' ? -(t.total - lineCost(t.lines ?? []))
  : 0
/** Sale + / sale return - (net sale nikalne ke liye) */
export const salesSign = (t: Txn) => (t.type === 'sale' ? 1 : t.type === 'sale_return' ? -1 : 0)

export const itemStatus = (i: Item) =>
  i.stock < 0 ? 'negative' : i.stock === 0 ? 'out' : i.stock <= i.minStock ? 'low' : 'ok'
export const belowCost = (i: Item) => i.salePrice < i.purchasePrice
export const margin = (i: Item) => (i.salePrice > 0 ? ((i.salePrice - i.purchasePrice) / i.salePrice) * 100 : 0)

export async function exportBackup() {
  const [parties, items, txns, accounts, meta] = await Promise.all([db.parties.toArray(), db.items.toArray(), db.txns.toArray(), db.accounts.toArray(), db.meta.toArray()])
  return JSON.stringify({ app: 'ka-traders', version: 3, exportedAt: new Date().toISOString(), parties, items, txns, accounts, meta })
}

export async function importBackup(json: string) {
  const data = JSON.parse(json)
  if (data.app !== 'ka-traders' || !Array.isArray(data.parties) || !Array.isArray(data.items) || !Array.isArray(data.txns))
    throw new Error('invalid backup')
  const accounts: Account[] = Array.isArray(data.accounts) && data.accounts.length ? data.accounts : [defaultAccount()]
  // Purana (version 1) backup: method ki jagah accountId
  const txns = (data.txns as (Txn & { method?: string })[]).map(({ method: _m, ...t }) => ({ ...t, accountId: t.accountId ?? CASH_ID }))
  await db.transaction('rw', ALL(), async () => {
    await Promise.all(ALL().map(t => t.clear()))
    await db.parties.bulkAdd(data.parties)
    await db.items.bulkAdd(data.items)
    await db.accounts.bulkAdd(accounts)
    await db.txns.bulkAdd(txns)
    if (Array.isArray(data.meta)) await db.meta.bulkAdd(data.meta)
  })
}
