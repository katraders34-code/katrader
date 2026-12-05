import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, MapPin, MessageCircle, Pencil, Percent, Phone, Printer, ShoppingCart, Truck, Undo2 } from 'lucide-react'
import { balanceEffect, db } from '../db'
import { DiscountForm, PartyForm, PaymentForm } from '../forms'
import { useT } from '../i18n'
import { BUSINESS, fmtDate, money, num, waLink } from '../lib'
import { Badge, Btn, Card } from '../ui'

const linkCls = 'inline-flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700'

export default function PartyDetail() {
  const t = useT()
  const { id = '' } = useParams()
  const nav = useNavigate()
  const party = useLiveQuery(() => db.parties.get(id), [id])
  const txns = useLiveQuery(() => db.txns.where('partyId').equals(id).toArray(), [id]) ?? []
  const [modal, setModal] = useState<'edit' | 'in' | 'out' | 'disc' | null>(null)
  if (!party) return null

  // General ledger: debit = party ka lena barha, credit = kam hua
  let run = party.opening
  const rows = [...txns].sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt).map(x => {
    const e = balanceEffect(x)
    run += e
    return { x, debit: e > 0 ? e : 0, credit: e < 0 ? -e : 0, bal: run }
  })
  const totalDebit = rows.reduce((s, r) => s + r.debit, 0)
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0)
  const side = (b: number) => (b > 0 ? t('toReceive') : b < 0 ? t('toPay') : '')
  const bal = (b: number) => `${num(Math.abs(b))} ${b > 0 ? 'Dr' : b < 0 ? 'Cr' : ''}`
  const reminder = `Assalam o Alaikum ${party.name},\n${BUSINESS.name} ki taraf se yaad dehani: aap ka baqaya ${money(party.balance)} hai. Meherbani kar ke adaigi kar dein. Shukriya.`
  const overLimit = party.creditLimit > 0 && party.balance > party.creditLimit
  const supplier = party.type === 'supplier'

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="no-print flex justify-between gap-2">
        <Btn variant="ghost" onClick={() => nav(-1)}><ArrowLeft className="size-4" />{t('back')}</Btn>
        <Btn variant="ghost" onClick={() => window.print()}><Printer className="size-4" />{t('print')} {t('statement')}</Btn>
      </div>

      <Card className="p-5">
        <div className="mb-3 hidden border-b border-slate-200 pb-3 print:block">
          <div className="text-lg font-black text-brand-700">{BUSINESS.name}</div>
          <div className="text-xs text-slate-500">{BUSINESS.address} · {BUSINESS.phones}</div>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">{party.name}</h1>
              <Badge tone={supplier ? 'blue' : 'slate'}>{t(party.type)}</Badge>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5" />{party.phone || t('noPhone')}</span>
              {party.area && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />{party.area}</span>}
              {party.creditLimit > 0 && <span>{t('creditLimit')}: {money(party.creditLimit)}</span>}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold text-slate-500">{t('balance')}</div>
            <div className={`num text-2xl font-extrabold tracking-tight ${party.balance > 0 ? 'text-emerald-600' : party.balance < 0 ? 'text-rose-600' : ''}`}>{money(Math.abs(party.balance))}</div>
            <div className="text-xs font-medium text-slate-500">{side(party.balance) || t('settled')}</div>
          </div>
        </div>
        {overLimit && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{t('warnCreditLimit')}</p>}

        <div className="no-print mt-4 flex flex-wrap gap-2">
          {supplier ? (
            <>
              <Btn onClick={() => setModal('out')}><ArrowUpRight className="size-4" />{t('makePayment')}</Btn>
              <Link to={`/purchase?party=${party.id}`} className={linkCls}><Truck className="size-4" />{t('purchase')}</Link>
              <Link to={`/purchase-return?party=${party.id}`} className={linkCls}><Undo2 className="size-4" />{t('purchase_return')}</Link>
              <Btn variant="ghost" onClick={() => setModal('in')}><ArrowDownLeft className="size-4" />{t('receivePayment')}</Btn>
            </>
          ) : (
            <>
              <Btn variant="success" onClick={() => setModal('in')}><ArrowDownLeft className="size-4" />{t('receivePayment')}</Btn>
              <Link to={`/sale?party=${party.id}`} className={linkCls}><ShoppingCart className="size-4" />{t('sale')}</Link>
              <Link to={`/sale-return?party=${party.id}`} className={linkCls}><Undo2 className="size-4" />{t('sale_return')}</Link>
              <Btn variant="ghost" onClick={() => setModal('out')}><ArrowUpRight className="size-4" />{t('makePayment')}</Btn>
            </>
          )}
          {party.balance > 0 && (party.phone
            ? <a href={waLink(party.phone, reminder)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700"><MessageCircle className="size-4" />{t('sendReminder')}</a>
            : <Btn variant="ghost" onClick={() => setModal('edit')}><MessageCircle className="size-4" />{t('addPhoneForReminder')}</Btn>)}
          <Btn variant="ghost" onClick={() => setModal('edit')} aria-label={t('editParty')}><Pencil className="size-4" /></Btn>
        </div>
      </Card>

      {supplier && (
        <Card className="no-print p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold"><Percent className="size-4 text-brand-600" />{t('companyDiscounts')}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{t('companyDiscountsSub')}</p>
            </div>
            <Btn variant="soft" onClick={() => setModal('disc')}><Pencil className="size-4" />{t('edit')}</Btn>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.keys(party.discounts ?? {}).length === 0
              ? <span className="text-sm text-slate-400">{t('noDiscounts')}</span>
              : Object.entries(party.discounts!).sort(([a], [b]) => (a === '*' ? 1 : b === '*' ? -1 : a.localeCompare(b))).map(([c, pct]) => (
                <span key={c} className="inline-flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-1.5 text-sm">
                  <span className="font-medium text-slate-700">{c === '*' ? t('allOtherCompanies') : c}</span>
                  <b className="num text-brand-700">{pct}%</b>
                </span>
              ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold">{t('ledger')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <th className="px-4 py-2.5 text-left font-semibold">{t('date')}</th>
                <th className="px-3 py-2.5 text-left font-semibold">{t('detail')}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t('debit')}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t('credit')}</th>
                <th className="px-4 py-2.5 text-right font-semibold">{t('balance')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-slate-50/50">
                <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">—</td>
                <td className="px-3 py-2.5"><div className="font-semibold">{t('openingBalance')}</div><div className="text-xs text-slate-500">{t('fromOldSoftware')}</div></td>
                <td className="num px-3 py-2.5 text-right">{party.opening > 0 ? num(party.opening) : ''}</td>
                <td className="num px-3 py-2.5 text-right">{party.opening < 0 ? num(-party.opening) : ''}</td>
                <td className="num whitespace-nowrap px-4 py-2.5 text-right font-bold">{bal(party.opening)}</td>
              </tr>
              {rows.map(({ x, debit, credit, bal: b }) => (
                <tr key={x.id} onClick={() => nav(`/txn/${x.id}`)} className="cursor-pointer hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{fmtDate(x.date)}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold">{t(x.type)} <span className="font-normal text-slate-400">{x.no}</span></div>
                    {x.lines && x.paid > 0 && <div className="text-xs text-slate-500">{t('total')} {num(x.total)} · {t('paid')} {num(x.paid)}</div>}
                    {x.note && <div className="text-xs text-slate-500">{x.note}</div>}
                  </td>
                  <td className="num px-3 py-2.5 text-right">{debit ? num(debit) : ''}</td>
                  <td className="num px-3 py-2.5 text-right">{credit ? num(credit) : ''}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right font-bold">{bal(b)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-extrabold">
                <td className="px-4 py-2.5" colSpan={2}>{t('total')}</td>
                <td className="num px-3 py-2.5 text-right">{num(totalDebit + Math.max(party.opening, 0))}</td>
                <td className="num px-3 py-2.5 text-right">{num(totalCredit + Math.max(-party.opening, 0))}</td>
                <td className="num whitespace-nowrap px-4 py-2.5 text-right">{bal(party.balance)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {modal === 'edit' && <PartyForm party={party} onClose={() => setModal(null)} />}
      {modal === 'disc' && <DiscountForm party={party} onClose={() => setModal(null)} />}
      {modal === 'in' && <PaymentForm mode="payment_in" party={party} onClose={() => setModal(null)} />}
      {modal === 'out' && <PaymentForm mode="payment_out" party={party} onClose={() => setModal(null)} />}
    </div>
  )
}
