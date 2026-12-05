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

export const db = new Dexie('ka-traders') as Dexie & {
  parties: EntityTable<Party, 'id'>
  items: EntityTable<Item, 'id'>
  txns: EntityTable<Txn, 'id'>
  accounts: EntityTable<Account, 'id'>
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

const seedRows = () => {
  const now = Date.now()
  return {
    parties: seed.parties.map(p => ({ ...p, id: 'p' + p.id, type: p.type as Party['type'], updatedAt: now })),
    items: seed.items.map(i => ({ ...i, id: 'i' + i.id, updatedAt: now })),
  }
}

db.on('populate', tx => {
  const rows = seedRows()
  tx.table('parties').bulkAdd(rows.parties)
  tx.table('items').bulkAdd(rows.items)
  tx.table('accounts').add(defaultAccount())
})

const ALL = () => [db.parties, db.items, db.txns, db.accounts]

export async function resetToSeed() {
  const rows = seedRows()
  await db.transaction('rw', ALL(), async () => {
    await Promise.all(ALL().map(t => t.clear()))
    await db.parties.bulkAdd(rows.parties)
    await db.items.bulkAdd(rows.items)
    await db.accounts.add(defaultAccount())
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
  type === 'sale' || type === 'payment_in' || type === 'purchase_return' ? 1 : type === 'transfer' || isOrder(type) ? 0 : -1

/** Kisi ek account par transaction ka asar */
export const cashEffect = (t: Txn, accountId: string) =>
  t.type === 'transfer'
    ? (t.toAccountId === accountId ? t.total : 0) - (t.accountId === accountId ? t.total : 0)
    : t.accountId === accountId ? cashDir(t.type) * t.paid : 0

const PREFIX: Record<TxnType, string> = {
  sale: 'S', purchase: 'P', sale_return: 'SR', purchase_return: 'PR', payment_in: 'R', payment_out: 'V', expense: 'E', transfer: 'T',
  estimate: 'EST', sale_order: 'SO', purchase_order: 'PO',
}

async function nextNo(type: TxnType) {
  const n = await db.txns.where('type').equals(type).count()
  return `${PREFIX[type]}-${String(n + 1).padStart(4, '0')}`
}

async function applyEffects(t: Txn, sign: 1 | -1) {
  if (t.partyId) {
    const p = await db.parties.get(t.partyId)
    if (p) await db.parties.update(p.id, { balance: p.balance + sign * balanceEffect(t), updatedAt: Date.now() })
  }
  const dir = stockDir(t.type) * sign
  if (t.lines && dir) {
    for (const l of t.lines) {
      const it = await db.items.get(l.itemId)
      if (!it) continue
      const patch: Partial<Item> = { stock: it.stock + dir * l.qty, updatedAt: Date.now() }
      if (t.type === 'purchase' && sign === 1) {
        patch.purchasePrice = l.rate
        if (l.mrp) patch.mrp = l.mrp
      }
      await db.items.update(it.id, patch)
    }
  }
}

export type NewTxn = Omit<Txn, 'id' | 'no' | 'updatedAt' | 'partyName'>

export async function addTxn(input: NewTxn) {
  return db.transaction('rw', db.parties, db.items, db.txns, async () => {
    const party = input.partyId ? await db.parties.get(input.partyId) : undefined
    const t: Txn = { ...input, id: uid(), no: await nextNo(input.type), partyName: party?.name, updatedAt: Date.now() }
    await db.txns.add(t)
    await applyEffects(t, 1)
    return t.id
  })
}

export async function deleteTxn(id: string) {
  return db.transaction('rw', db.parties, db.items, db.txns, async () => {
    const t = await db.txns.get(id)
    if (!t) return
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
  const [parties, items, txns, accounts] = await Promise.all([db.parties.toArray(), db.items.toArray(), db.txns.toArray(), db.accounts.toArray()])
  return JSON.stringify({ app: 'ka-traders', version: 2, exportedAt: new Date().toISOString(), parties, items, txns, accounts })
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
  })
}
