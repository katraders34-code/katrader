import { balanceEffect, cashDir, cashEffect, isOrder, itemStatus, lineCost, profitOf, salesSign, stockDir, type Account, type Item, type Party, type Txn, type TxnType } from './db'
import { catLabel, txnTitle, type Key } from './i18n'
import { fmtDate } from './lib'

export type Cell = string | number
export interface Result { head: string[]; rows: Cell[][]; foot?: Cell[] }
export interface Ctx {
  t: (k: Key) => string
  /** Chuni hui tareekhon ke andar ki entries, purani se nayi */
  txns: Txn[]
  /** Tamam entries, purani se nayi */
  all: Txn[]
  items: Item[]
  parties: Party[]
  accounts: Account[]
  from: string
  partyId: string
  itemId: string
  accountId: string
}
export type Group = 'grp_txn' | 'grp_party' | 'grp_item' | 'grp_business' | 'grp_expense' | 'grp_order'
export interface Def {
  id: string
  group: Group
  title: Key
  needs?: 'party' | 'item' | 'account'
  /** none = tareekh nahi lagti (aaj ki position) */
  preset?: 'today' | 'month' | 'all' | 'none'
  run: (c: Ctx) => Result
}

const sumCols = (t: Ctx['t'], rows: Cell[][], n: number, cols: number[]) => {
  const f: Cell[] = Array(n).fill('')
  f[0] = t('total')
  cols.forEach(c => { f[c] = rows.reduce((s, r) => s + (typeof r[c] === 'number' ? (r[c] as number) : 0), 0) })
  return f
}
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—')

/** sale side (s) ya purchase side (p), return minus */
const side = (ty: TxnType): ['s' | 'p', number] | null =>
  ty === 'sale' ? ['s', 1] : ty === 'sale_return' ? ['s', -1] : ty === 'purchase' ? ['p', 1] : ty === 'purchase_return' ? ['p', -1] : null

/** Lines ko kisi key par jama karo: sale/purchase tadaad aur raqam */
function lineAgg(txns: Txn[], keyOf: (x: Txn, lineName: string) => string | undefined, lineFilter?: (itemId: string) => boolean) {
  const m = new Map<string, [number, number, number, number]>()
  for (const x of txns) {
    const sd = side(x.type)
    if (!sd) continue
    for (const l of x.lines ?? []) {
      if (lineFilter && !lineFilter(l.itemId)) continue
      const k = keyOf(x, l.name)
      if (!k) continue
      const a = m.get(k) ?? [0, 0, 0, 0]
      const o = sd[0] === 's' ? 0 : 2
      a[o] += sd[1] * l.qty; a[o + 1] += sd[1] * l.qty * l.rate
      m.set(k, a)
    }
  }
  return [...m].map(([k, a]) => [k, ...a] as Cell[]).sort((a, b) => (b[2] as number) + (b[4] as number) - (a[2] as number) - (a[4] as number))
}

function billReport(c: Ctx, kind: 's' | 'p'): Result {
  const rows = c.txns.filter(x => side(x.type)?.[0] === kind).map(x => {
    const s = side(x.type)![1]
    return [fmtDate(x.date), x.no, x.partyName ?? '', c.t(x.type), s * x.total, s * x.paid, s * (x.total - x.paid)] as Cell[]
  })
  return { head: [c.t('date'), c.t('billNo'), c.t('party'), c.t('type'), c.t('total'), c.t('paid'), c.t('balanceDue')], rows, foot: sumCols(c.t, rows, 7, [4, 5, 6]) }
}

function dayBook(c: Ctx): Result {
  const rows = c.txns.map(x => [
    fmtDate(x.date), x.no, c.t(x.type), txnTitle(c.t, x), x.total,
    cashDir(x.type) > 0 ? x.paid : 0, cashDir(x.type) < 0 ? x.paid : 0,
  ] as Cell[])
  return { head: [c.t('date'), c.t('billNo'), c.t('type'), c.t('detail'), c.t('total'), c.t('moneyIn'), c.t('moneyOut')], rows, foot: sumCols(c.t, rows, 7, [5, 6]) }
}

/** Cash/bank ka chalta hua hisaab; accountId khali ho to tamam accounts */
function moneyBook(c: Ctx, accountId: string): Result {
  const accs = c.accounts.filter(a => !accountId || a.id === accountId)
  const eff = (x: Txn) => accs.reduce((s, a) => s + cashEffect(x, a.id), 0)
  let run = accs.reduce((s, a) => s + a.opening, 0) + c.all.filter(x => c.from && x.date < c.from).reduce((s, x) => s + eff(x), 0)
  const rows: Cell[][] = [['', '', c.t('openingBalance'), '', '', '', run]]
  for (const x of c.txns) {
    const e = eff(x)
    if (!e) continue
    run += e
    rows.push([fmtDate(x.date), x.no, c.t(x.type), txnTitle(c.t, x), e > 0 ? e : 0, e < 0 ? -e : 0, run])
  }
  const foot = sumCols(c.t, rows, 7, [4, 5]); foot[6] = run
  return { head: [c.t('date'), c.t('billNo'), c.t('type'), c.t('detail'), c.t('moneyIn'), c.t('moneyOut'), c.t('balance')], rows, foot }
}

/** Har din (ya mahine) ki ek line: kitne bill, kitni sale, naqd/udhaar, wasooli, kharcha, munafa aur din ke aakhir mein cash+bank */
function periodSummary(c: Ctx, keyOf: (date: string) => string, label: (k: string) => string): Result {
  const eff = (x: Txn) => c.accounts.reduce((s, a) => s + cashEffect(x, a.id), 0)
  let run = c.accounts.reduce((s, a) => s + a.opening, 0) + c.all.filter(x => c.from && x.date < c.from).reduce((s, x) => s + eff(x), 0)
  const m = new Map<string, number[]>()
  for (const x of c.txns) {
    const k = keyOf(x.date)
    // 0 bills, 1 net sale, 2 naqd, 3 udhaar, 4 wasooli, 5 purchase, 6 kharcha, 7 munafa, 8 aaya, 9 gaya, 10 closing
    const a = m.get(k) ?? Array(11).fill(0)
    const s = salesSign(x)
    if (x.type === 'sale') a[0]++
    if (s) { a[1] += s * x.total; a[2] += s * x.paid; a[3] += s * (x.total - x.paid); a[7] += profitOf(x) }
    if (x.type === 'payment_in') a[4] += x.total
    if (x.type === 'purchase') a[5] += x.total
    if (x.type === 'purchase_return') a[5] -= x.total
    if (x.type === 'expense') { a[6] += x.total; a[7] -= x.total }
    const e = eff(x)
    if (x.type !== 'transfer') { if (e > 0) a[8] += e; else a[9] -= e }
    run += e
    a[10] = run
    m.set(k, a)
  }
  const rows = [...m].map(([k, a]) => [label(k), ...a] as Cell[])
  const foot = sumCols(c.t, rows, 12, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); foot[11] = run
  return {
    head: [c.t('date'), c.t('bills'), c.t('netSale'), c.t('cashSale'), c.t('creditSale'), c.t('payment_in'), c.t('purchase'),
      c.t('expenses'), c.t('netProfit'), c.t('moneyIn'), c.t('moneyOut'), c.t('cashBankClosing')],
    rows, foot,
  }
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const REPORTS: Def[] = [
  { id: 'dailysum', group: 'grp_txn', title: 'r_dailysum', run: c => periodSummary(c, d => d, fmtDate) },
  { id: 'monthlysum', group: 'grp_txn', title: 'r_monthlysum', preset: 'all', run: c => periodSummary(c, d => d.slice(0, 7), k => `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`) },
  { id: 'sale', group: 'grp_txn', title: 'r_sale', run: c => billReport(c, 's') },
  { id: 'purchase', group: 'grp_txn', title: 'r_purchase', run: c => billReport(c, 'p') },
  { id: 'daybook', group: 'grp_txn', title: 'r_daybook', preset: 'today', run: dayBook },
  { id: 'all', group: 'grp_txn', title: 'r_all', run: dayBook },
  {
    id: 'billprofit', group: 'grp_txn', title: 'r_billprofit', run: c => {
      const rows = c.txns.filter(x => salesSign(x)).map(x => {
        const s = salesSign(x)
        return [fmtDate(x.date), x.no, x.partyName ?? '', s * x.total, s * lineCost(x.lines ?? []), profitOf(x), pct(profitOf(x), s * x.total)] as Cell[]
      })
      const foot = sumCols(c.t, rows, 7, [3, 4, 5]); foot[6] = pct(foot[5] as number, foot[3] as number)
      return { head: [c.t('date'), c.t('billNo'), c.t('party'), c.t('saleAmount'), c.t('cogs'), c.t('profit'), c.t('profitRatio')], rows, foot }
    },
  },
  { id: 'cashflow', group: 'grp_txn', title: 'r_cashflow', run: c => moneyBook(c, '') },
  {
    id: 'balance', group: 'grp_txn', title: 'r_balance', preset: 'none', run: c => {
      const accs = c.accounts.map(a => [a.name, a.opening + c.all.reduce((s, x) => s + cashEffect(x, a.id), 0)] as Cell[])
      const rec = c.parties.filter(p => p.balance > 0).reduce((s, p) => s + p.balance, 0)
      const pay = -c.parties.filter(p => p.balance < 0).reduce((s, p) => s + p.balance, 0)
      const stock = c.items.reduce((s, i) => s + Math.max(i.stock, 0) * i.purchasePrice, 0)
      const assets = accs.reduce((s, a) => s + (a[1] as number), 0) + rec + stock
      return {
        head: [c.t('detail'), c.t('amount')],
        rows: [
          [c.t('assets'), ''], ...accs, [c.t('totalReceivable'), rec], [c.t('stockValue'), stock], [c.t('totalAssets'), assets],
          [c.t('liabilities'), ''], [c.t('totalPayable'), pay],
        ],
        foot: [c.t('ownerEquity'), assets - pay],
      }
    },
  },

  {
    id: 'partystmt', group: 'grp_party', title: 'r_partystmt', needs: 'party', run: c => {
      const p = c.parties.find(x => x.id === c.partyId)!
      let run = p.opening + c.all.filter(x => x.partyId === p.id && c.from && x.date < c.from).reduce((s, x) => s + balanceEffect(x), 0)
      const rows: Cell[][] = [['', '', c.t('openingBalance'), run > 0 ? run : 0, run < 0 ? -run : 0, run]]
      for (const x of c.txns.filter(x => x.partyId === p.id && !isOrder(x.type))) {
        const e = balanceEffect(x)
        run += e
        rows.push([fmtDate(x.date), x.no, c.t(x.type), e > 0 ? e : 0, e < 0 ? -e : 0, run])
      }
      const foot = sumCols(c.t, rows, 6, [3, 4]); foot[5] = run
      return { head: [c.t('date'), c.t('billNo'), c.t('type'), c.t('debit'), c.t('credit'), c.t('balance')], rows, foot }
    },
  },
  {
    id: 'allparties', group: 'grp_party', title: 'r_allparties', preset: 'none', run: c => {
      const rows = [...c.parties].sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
        .map(p => [p.name, c.t(p.type), p.area, p.phone, p.balance > 0 ? p.balance : 0, p.balance < 0 ? -p.balance : 0] as Cell[])
      return { head: [c.t('party'), c.t('type'), c.t('area'), c.t('phone'), c.t('receivable'), c.t('payable')], rows, foot: sumCols(c.t, rows, 6, [4, 5]) }
    },
  },
  {
    id: 'partyitems', group: 'grp_party', title: 'r_partyitems', needs: 'party', run: c => {
      const rows = lineAgg(c.txns.filter(x => x.partyId === c.partyId), (_x, name) => name)
      return { head: [c.t('item'), c.t('saleQty'), c.t('saleAmount'), c.t('purchaseQty'), c.t('purchaseAmount')], rows, foot: sumCols(c.t, rows, 5, [1, 2, 3, 4]) }
    },
  },
  {
    id: 'byparty', group: 'grp_party', title: 'r_byparty', run: c => {
      const m = new Map<string, [number, number]>()
      for (const x of c.txns) {
        const sd = side(x.type)
        if (!sd || !x.partyName) continue
        const a = m.get(x.partyName) ?? [0, 0]
        a[sd[0] === 's' ? 0 : 1] += sd[1] * x.total
        m.set(x.partyName, a)
      }
      const rows = [...m].map(([k, a]) => [k, ...a] as Cell[]).sort((a, b) => (b[1] as number) + (b[2] as number) - (a[1] as number) - (a[2] as number))
      return { head: [c.t('party'), c.t('saleAmount'), c.t('purchaseAmount')], rows, foot: sumCols(c.t, rows, 3, [1, 2]) }
    },
  },

  {
    id: 'stocksummary', group: 'grp_item', title: 'r_stocksummary', preset: 'none', run: c => {
      const rows = [...c.items].sort((a, b) => a.name.localeCompare(b.name))
        .map(i => [i.name, i.brand, i.salePrice, i.purchasePrice, i.stock, Math.max(i.stock, 0) * i.purchasePrice] as Cell[])
      return { head: [c.t('item'), c.t('brand'), c.t('salePrice'), c.t('purchasePrice'), c.t('stockQty'), c.t('value')], rows, foot: sumCols(c.t, rows, 6, [4, 5]) }
    },
  },
  {
    id: 'itemparty', group: 'grp_item', title: 'r_itemparty', needs: 'item', run: c => {
      const rows = lineAgg(c.txns, x => x.partyName, id => id === c.itemId)
      return { head: [c.t('party'), c.t('saleQty'), c.t('saleAmount'), c.t('purchaseQty'), c.t('purchaseAmount')], rows, foot: sumCols(c.t, rows, 5, [1, 2, 3, 4]) }
    },
  },
  {
    id: 'lowstock', group: 'grp_item', title: 'r_lowstock', preset: 'none', run: c => ({
      head: [c.t('item'), c.t('brand'), c.t('stockQty'), c.t('minStock'), c.t('status')],
      rows: c.items.filter(i => itemStatus(i) !== 'ok').sort((a, b) => a.stock - b.stock)
        .map(i => [i.name, i.brand, i.stock, i.minStock, c.t(itemStatus(i) === 'low' ? 'lowStock' : itemStatus(i) === 'out' ? 'outOfStock' : 'negativeStock')]),
    }),
  },
  {
    id: 'itemdetail', group: 'grp_item', title: 'r_itemdetail', needs: 'item', run: c => {
      const it = c.items.find(i => i.id === c.itemId)!
      const moved = (x: Txn) => stockDir(x.type) * (x.lines ?? []).filter(l => l.itemId === it.id).reduce((s, l) => s + l.qty, 0)
      // Opening = aaj ka stock minus is muddat aur us ke baad ki harkat
      let run = it.stock - c.all.filter(x => !c.from || x.date >= c.from).reduce((s, x) => s + moved(x), 0)
      const rows: Cell[][] = [['', '', c.t('openingQty'), '', '', '', '', run]]
      for (const x of c.txns) {
        const q = moved(x)
        if (!q) continue
        run += q
        rows.push([fmtDate(x.date), x.no, c.t(x.type), x.partyName ?? '', q > 0 ? q : 0, q < 0 ? -q : 0, x.lines!.find(l => l.itemId === it.id)!.rate, run])
      }
      const foot = sumCols(c.t, rows, 8, [4, 5]); foot[7] = run
      return { head: [c.t('date'), c.t('billNo'), c.t('type'), c.t('party'), c.t('qtyIn'), c.t('qtyOut'), c.t('rate'), c.t('stockQty')], rows, foot }
    },
  },
  {
    id: 'stockdetail', group: 'grp_item', title: 'r_stockdetail', run: c => {
      const inRange = new Set(c.txns.map(x => x.id))
      const io = new Map<string, [number, number, number]>() // [in, out, baad ki harkat]
      for (const x of c.all) {
        const d = stockDir(x.type)
        if (!d) continue
        for (const l of x.lines ?? []) {
          const a = io.get(l.itemId) ?? [0, 0, 0]
          if (inRange.has(x.id)) a[d > 0 ? 0 : 1] += l.qty
          else if (!c.from || x.date > c.from) a[2] += d * l.qty
          io.set(l.itemId, a)
        }
      }
      const rows = [...c.items].sort((a, b) => a.name.localeCompare(b.name)).map(i => {
        const [qin, qout, after] = io.get(i.id) ?? [0, 0, 0]
        const closing = i.stock - after
        return [i.name, closing - qin + qout, qin, qout, closing] as Cell[]
      })
      return { head: [c.t('item'), c.t('openingQty'), c.t('qtyIn'), c.t('qtyOut'), c.t('closingQty')], rows, foot: sumCols(c.t, rows, 5, [1, 2, 3, 4]) }
    },
  },
  {
    id: 'stockbrand', group: 'grp_item', title: 'r_stockbrand', preset: 'none', run: c => {
      const m = new Map<string, [number, number, number]>()
      for (const i of c.items) {
        const a = m.get(i.brand) ?? [0, 0, 0]
        a[0] += 1; a[1] += Math.max(i.stock, 0); a[2] += Math.max(i.stock, 0) * i.purchasePrice
        m.set(i.brand, a)
      }
      const rows = [...m].map(([k, a]) => [k, ...a] as Cell[]).sort((a, b) => (b[3] as number) - (a[3] as number))
      return { head: [c.t('brand'), c.t('itemsCount'), c.t('stockQty'), c.t('value')], rows, foot: sumCols(c.t, rows, 4, [1, 2, 3]) }
    },
  },

  { id: 'bank', group: 'grp_business', title: 'r_bank', needs: 'account', run: c => moneyBook(c, c.accountId) },
  {
    id: 'discount', group: 'grp_business', title: 'r_discount', run: c => {
      const m = new Map<string, [number, number]>()
      for (const x of c.txns) {
        const sd = side(x.type)
        if (!sd || !x.discount || !x.partyName) continue
        const a = m.get(x.partyName) ?? [0, 0]
        a[sd[0] === 's' ? 0 : 1] += sd[1] * x.discount
        m.set(x.partyName, a)
      }
      const rows = [...m].map(([k, a]) => [k, ...a] as Cell[])
      return { head: [c.t('party'), c.t('saleDiscount'), c.t('purchaseDiscount')], rows, foot: sumCols(c.t, rows, 3, [1, 2]) }
    },
  },

  {
    id: 'exptxn', group: 'grp_expense', title: 'r_exptxn', run: c => {
      const acc = new Map(c.accounts.map(a => [a.id, a.name]))
      const rows = c.txns.filter(x => x.type === 'expense').map(x => [fmtDate(x.date), x.no, catLabel(c.t, x.category), acc.get(x.accountId) ?? '', x.note, x.total] as Cell[])
      return { head: [c.t('date'), c.t('billNo'), c.t('category'), c.t('account'), c.t('note'), c.t('amount')], rows, foot: sumCols(c.t, rows, 6, [5]) }
    },
  },
  {
    id: 'expcat', group: 'grp_expense', title: 'r_expcat', run: c => {
      const m = new Map<string, number>()
      c.txns.filter(x => x.type === 'expense').forEach(x => m.set(x.category ?? 'other', (m.get(x.category ?? 'other') ?? 0) + x.total))
      const total = [...m.values()].reduce((s, v) => s + v, 0)
      const rows = [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => [catLabel(c.t, k), v, pct(v, total)] as Cell[])
      return { head: [c.t('category'), c.t('amount'), c.t('share')], rows, foot: [c.t('total'), total, ''] }
    },
  },

  {
    id: 'orders', group: 'grp_order', title: 'r_orders', run: c => {
      const rows = c.txns.filter(x => isOrder(x.type)).map(x => [fmtDate(x.date), x.no, c.t(x.type), x.partyName ?? '', x.total, x.converted ? `${c.t('converted')} → ${x.converted}` : c.t('open')] as Cell[])
      return { head: [c.t('date'), c.t('billNo'), c.t('type'), c.t('party'), c.t('total'), c.t('status')], rows, foot: sumCols(c.t, rows, 6, [4]) }
    },
  },
]
