import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, MapPin, MessageCircle, Pencil, Phone, ShoppingCart, Truck } from 'lucide-react'
import { balanceEffect, db } from '../db'
import { PartyForm, PaymentForm } from '../forms'
import { useT } from '../i18n'
import { BUSINESS, fmtDate, money, waLink } from '../lib'
import { Badge, Btn, Card, Empty } from '../ui'

export default function PartyDetail() {
  const t = useT()
  const { id = '' } = useParams()
  const nav = useNavigate()
  const party = useLiveQuery(() => db.parties.get(id), [id])
  const txns = useLiveQuery(() => db.txns.where('partyId').equals(id).sortBy('date'), [id]) ?? []
  const [modal, setModal] = useState<'edit' | 'in' | 'out' | null>(null)
  if (!party) return null

  let run = party.opening
  const rows = txns.map(x => ({ x, bal: (run += balanceEffect(x)) })).reverse()
  const side = (b: number) => (b > 0 ? t('toReceive') : b < 0 ? t('toPay') : '')
  const reminder = `Assalam o Alaikum ${party.name},\n${BUSINESS.name} ki taraf se yaad dehani: aap ka baqaya ${money(party.balance)} hai. Meherbani kar ke adaigi kar dein. Shukriya.`
  const overLimit = party.creditLimit > 0 && party.balance > party.creditLimit

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Btn variant="ghost" onClick={() => nav(-1)}><ArrowLeft className="size-4" />{t('back')}</Btn>

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">{party.name}</h1>
              <Badge tone={party.type === 'supplier' ? 'blue' : 'slate'}>{t(party.type)}</Badge>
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

        <div className="mt-4 flex flex-wrap gap-2">
          <Btn variant="success" onClick={() => setModal('in')}><ArrowDownLeft className="size-4" />{t('receivePayment')}</Btn>
          <Btn variant="ghost" onClick={() => setModal('out')}><ArrowUpRight className="size-4" />{t('makePayment')}</Btn>
          <Link to={`/sale?party=${party.id}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700"><ShoppingCart className="size-4" />{t('sale')}</Link>
          <Link to={`/purchase?party=${party.id}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700"><Truck className="size-4" />{t('purchase')}</Link>
          {party.balance > 0 && (party.phone
            ? <a href={waLink(party.phone, reminder)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700"><MessageCircle className="size-4" />{t('sendReminder')}</a>
            : <Btn variant="ghost" onClick={() => setModal('edit')}><MessageCircle className="size-4" />{t('addPhoneForReminder')}</Btn>)}
          <Btn variant="ghost" onClick={() => setModal('edit')} aria-label={t('editParty')}><Pencil className="size-4" /></Btn>
        </div>
      </Card>

      <Card>
        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold">{t('ledger')}</h2>
        <div className="divide-y divide-slate-100">
          {rows.map(({ x, bal }) => (
            <Link key={x.id} to={`/txn/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
              <div className="min-w-0">
                <div className="font-semibold">{t(x.type)} <span className="font-normal text-slate-400">· {x.no}</span></div>
                <div className="text-xs text-slate-500">{fmtDate(x.date)}{(x.type === 'sale' || x.type === 'purchase') && x.paid > 0 ? ` · ${t('paid')} ${money(x.paid)}` : ''}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="num font-bold">{money(x.total)}</div>
                <div className="num text-xs text-slate-500">{t('balance')}: {money(Math.abs(bal))} {side(bal)}</div>
              </div>
            </Link>
          ))}
          <div className="flex items-center justify-between gap-3 bg-slate-50/60 px-4 py-3 text-sm">
            <div><div className="font-semibold">{t('openingBalance')}</div><div className="text-xs text-slate-500">{t('fromOldSoftware')}</div></div>
            <div className="num font-bold">{money(Math.abs(party.opening))} <span className="text-xs font-medium text-slate-500">{side(party.opening)}</span></div>
          </div>
        </div>
        {rows.length === 0 && <Empty text={t('noTxnsYet')} />}
      </Card>

      {modal === 'edit' && <PartyForm party={party} onClose={() => setModal(null)} />}
      {modal === 'in' && <PaymentForm mode="payment_in" party={party} onClose={() => setModal(null)} />}
      {modal === 'out' && <PaymentForm mode="payment_out" party={party} onClose={() => setModal(null)} />}
    </div>
  )
}
