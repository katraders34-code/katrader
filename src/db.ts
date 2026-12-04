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
  updatedAt: number
}

export interface Item {
  id: string
  name: string
  brand: string
  salePrice: number
  purchasePrice: number
  stock: number
  minStock: number
  expiry: string
  updatedAt: number
}

export interface Line { itemId: string; name: string; qty: number; rate: number; cost: number }
export type TxnType = 'sale' | 'purchase' | 'payment_in' | 'payment_out' | 'expense'
export type Method = 'cash' | 'bank' | 'wallet' | 'cheque'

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
  paid: number
  method: Method
  note: string
  category?: string
  updatedAt: number
}

export const db = new Dexie('ka-traders') as Dexie & {
  parties: EntityTable<Party, 'id'>
  items: EntityTable<Item, 'id'>
  txns: EntityTable<Txn, 'id'>
}

db.version(1).stores({
  parties: 'id, name, type, updatedAt',
  items: 'id, name, brand, updatedAt',
  txns: 'id, type, date, partyId, updatedAt',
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
})

export async function resetToSeed() {
  const rows = seedRows()
  await db.transaction('rw', db.parties, db.items, db.txns, async () => {
    await Promise.all([db.parties.clear(), db.items.clear(), db.txns.clear()])
    await db.parties.bulkAdd(rows.parties)
    await db.items.bulkAdd(rows.items)
  })
}

/** Party balance par transaction ka asar */
export const balanceEffect = (t: Txn) =>
  t.type === 'sale' ? t.total - t.paid
  : t.type === 'purchase' ? -(t.total - t.paid)
  : t.type === 'payment_in' ? -t.total
  : t.type === 'payment_out' ? t.total
  : 0

const PREFIX: Record<TxnType, string> = { sale: 'S', purchase: 'P', payment_in: 'R', payment_out: 'V', expense: 'E' }

async function nextNo(type: TxnType) {
  const n = await db.txns.where('type').equals(type).count()
  return `${PREFIX[type]}-${String(n + 1).padStart(4, '0')}`
}

async function applyEffects(t: Txn, sign: 1 | -1) {
  if (t.partyId) {
    const p = await db.parties.get(t.partyId)
    if (p) await db.parties.update(p.id, { balance: p.balance + sign * balanceEffect(t), updatedAt: Date.now() })
  }
  if (t.lines && (t.type === 'sale' || t.type === 'purchase')) {
    const dir = (t.type === 'sale' ? -1 : 1) * sign
    for (const l of t.lines) {
      const it = await db.items.get(l.itemId)
      if (!it) continue
      const patch: Partial<Item> = { stock: it.stock + dir * l.qty, updatedAt: Date.now() }
      if (t.type === 'purchase' && sign === 1) patch.purchasePrice = l.rate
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
/** Sale ka gross profit (discount nikaal kar) */
export const saleProfit = (t: Txn) => (t.type === 'sale' && t.lines ? t.total - lineCost(t.lines) : 0)

export const itemStatus = (i: Item) =>
  i.stock < 0 ? 'negative' : i.stock === 0 ? 'out' : i.stock <= i.minStock ? 'low' : 'ok'
export const belowCost = (i: Item) => i.salePrice < i.purchasePrice
export const margin = (i: Item) => (i.salePrice > 0 ? ((i.salePrice - i.purchasePrice) / i.salePrice) * 100 : 0)

export async function exportBackup() {
  const [parties, items, txns] = await Promise.all([db.parties.toArray(), db.items.toArray(), db.txns.toArray()])
  return JSON.stringify({ app: 'ka-traders', version: 1, exportedAt: new Date().toISOString(), parties, items, txns })
}

export async function importBackup(json: string) {
  const data = JSON.parse(json)
  if (data.app !== 'ka-traders' || !Array.isArray(data.parties) || !Array.isArray(data.items) || !Array.isArray(data.txns))
    throw new Error('invalid backup')
  await db.transaction('rw', db.parties, db.items, db.txns, async () => {
    await Promise.all([db.parties.clear(), db.items.clear(), db.txns.clear()])
    await db.parties.bulkAdd(data.parties)
    await db.items.bulkAdd(data.items)
    await db.txns.bulkAdd(data.txns)
  })
}
