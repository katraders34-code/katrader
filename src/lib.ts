export const money = (n: number) => (n < 0 ? '-' : '') + 'Rs ' + Math.abs(Math.round(n)).toLocaleString('en-PK')
export const num = (n: number) => Number(n.toFixed(2)).toLocaleString('en-PK')

export const today = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export const fmtDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

/** 0314-2222847 -> 923142222847 (WhatsApp format) */
export const waNumber = (phone: string) => {
  const d = phone.replace(/\D/g, '')
  return d.startsWith('0') ? '92' + d.slice(1) : d
}

export const waLink = (phone: string, text: string) =>
  `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`

export const BUSINESS = {
  name: "K.A Trader's Wholesale",
  address: 'Shop No. 29, Haroon Center, Boltan Market, Karachi',
  phones: '0314-2222847 · 0313-8149065',
}
