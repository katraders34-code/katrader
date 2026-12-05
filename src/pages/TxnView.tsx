import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRightLeft, MessageCircle, Printer, Trash2 } from 'lucide-react'
import { db, deleteTxn, isBill, isOrder, lineTotal } from '../db'
import { txnTitle, useT } from '../i18n'
import { BUSINESS, fmtDate, money, num, waLink } from '../lib'
import { Btn, Card, confirmDialog, Empty, toast } from '../ui'

export default function TxnView() {
  const t = useT()
  const { id = '' } = useParams()
  const nav = useNavigate()
  const data = useLiveQuery(async () => {
    const x = await db.txns.get(id)
    return {
      x,
      party: x?.partyId ? await db.parties.get(x.partyId) : undefined,
      account: x ? await db.accounts.get(x.accountId) : undefined,
      toAccount: x?.toAccountId ? await db.accounts.get(x.toAccountId) : undefined,
    }
  }, [id])
  if (!data) return null
  const { x, party, account, toAccount } = data
  if (!x) return <Empty text={t('notFound')} />

  const bill = isBill(x.type)
  const order = isOrder(x.type)
  const due = x.total - x.paid
  const text = [
    `*${BUSINESS.name}*`,
    `${t(x.type)} ${x.no} · ${fmtDate(x.date)}`,
    ...(x.lines ?? []).map(l => `${l.name} — ${num(l.qty)} x ${num(l.rate)} = ${num(l.qty * l.rate)}`),
    `${t('total')}: ${money(x.total)}`,
    ...(bill ? [`${t('paid')}: ${money(x.paid)}`, `${t('thisBillDue')}: ${money(due)}`] : []),
    ...(party ? [`${t('balance')}: ${money(Math.abs(party.balance))}`] : []),
  ].join('\n')

  const remove = async () => {
    if (!(await confirmDialog({ title: t('deleteEntry'), text: t('confirmDelete'), yes: t('delete'), no: t('cancel'), danger: true }))) return
    await deleteTxn(x.id)
    toast(t('deleted'))
    nav(-1)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Btn variant="ghost" onClick={() => nav(-1)}><ArrowLeft className="size-4" />{t('back')}</Btn>
        <div className="ml-auto flex flex-wrap gap-2">
{order && !x.converted && (
            <Link to={`${x.type === 'purchase_order' ? '/purchase' : '/sale'}?from=${x.id}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white">
              <ArrowRightLeft className="size-4" />{x.type === 'purchase_order' ? t('convertToPurchase') : t('convertToSale')}
            </Link>
          )}
          <Btn variant="ghost" onClick={() => window.print()}><Printer className="size-4" />{t('print')}</Btn>
          {x.type !== 'transfer' && x.type !== 'expense' && (
            <a href={party?.phone ? waLink(party.phone, text) : `https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"><MessageCircle className="size-4" />WhatsApp</a>
          )}
          <Btn variant="danger" onClick={remove} aria-label={t('delete')}><Trash2 className="size-4" /></Btn>
        </div>
      </div>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="text-xl font-black tracking-tight text-brand-700">{BUSINESS.name}</div>
            <div className="mt-1 text-xs text-slate-500">{BUSINESS.address}</div>
            <div className="text-xs text-slate-500">{BUSINESS.phones}</div>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400">{t(x.type)}</div>
            <div className="num text-lg font-extrabold">{x.no}</div>
            <div className="text-xs text-slate-500">{fmtDate(x.date)}</div>
          </div>
        </div>

        <div className="py-4 text-sm">
          {x.type === 'transfer' ? (
            <div className="font-bold">{account?.name ?? '—'} → {toAccount?.name ?? '—'}</div>
          ) : (
            <>
              <div className="text-xs font-semibold text-slate-400">{x.type === 'expense' ? t('category') : t('party')}</div>
              {party ? <Link to={`/parties/${party.id}`} className="font-bold text-slate-900">{x.partyName}</Link> : <div className="font-bold">{txnTitle(t, x)}</div>}
              {party?.area && <div className="text-xs text-slate-500">{party.area}</div>}
            </>
          )}
        </div>

        {x.lines && x.lines.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 font-semibold">#</th><th className="py-2 font-semibold">{t('item')}</th>
                <th className="py-2 text-right font-semibold">{t('qty')}</th><th className="py-2 text-right font-semibold">{t('rate')}</th>
                <th className="py-2 text-right font-semibold">{t('amount')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {x.lines.map((l, i) => (
                <tr key={l.itemId}>
                  <td className="py-2 text-slate-400">{i + 1}</td><td className="py-2 font-medium">{l.name}</td>
                  <td className="num py-2 text-right">{num(l.qty)}</td><td className="num py-2 text-right">{num(l.rate)}</td>
                  <td className="num py-2 text-right font-semibold">{num(l.qty * l.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="ml-auto mt-4 w-full max-w-xs space-y-1.5 text-sm">
          {bill && (x.discount > 0 || !!x.tax) && (
            <>
              <div className="flex justify-between"><span className="text-slate-500">{t('subtotal')}</span><span className="num">{money(lineTotal(x.lines ?? []))}</span></div>
              {x.discount > 0 && <div className="flex justify-between"><span className="text-slate-500">{t('discount')}</span><span className="num">-{money(x.discount)}</span></div>}
              {!!x.tax && <div className="flex justify-between"><span className="text-slate-500">{t('tax')}</span><span className="num">+{money(x.tax)}</span></div>}
            </>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold"><span>{t('total')}</span><span className="num">{money(x.total)}</span></div>
          {bill && (
            <>
              <div className="flex justify-between"><span className="text-slate-500">{t('paid')}{x.paid > 0 && account ? ` (${account.name})` : ''}</span><span className="num">{money(x.paid)}</span></div>
              <div className="flex justify-between font-bold"><span>{t('thisBillDue')}</span><span className="num">{money(due)}</span></div>
            </>
          )}
          {order && <div className="flex justify-between"><span className="text-slate-500">{t('status')}</span><span className="font-semibold">{x.converted ? `${t('converted')} → ${x.converted}` : t('open')}</span></div>}
          {!bill && !order && x.type !== 'transfer' && <div className="flex justify-between"><span className="text-slate-500">{t('account')}</span><span>{account?.name ?? '—'}</span></div>}
          {party && (
            <div className="flex justify-between rounded-lg bg-slate-50 px-2 py-1.5"><span className="text-slate-500">{t('currentBalance')}</span>
              <span className="num font-bold">{money(Math.abs(party.balance))} {party.balance > 0 ? t('toReceive') : party.balance < 0 ? t('toPay') : ''}</span></div>
          )}
        </div>
        {x.note && <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">{t('note')}: {x.note}</p>}
      </Card>
    </div>
  )
}
