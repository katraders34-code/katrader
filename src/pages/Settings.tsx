import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { CloudOff, Download, Languages, Lock, RotateCcw, Smartphone, Store, Upload } from 'lucide-react'
import { useOnline } from '../App'
import { exportBackup, importBackup, resetToSeed } from '../db'
import { useLang, useT } from '../i18n'
import { BUSINESS, today } from '../lib'
import { Btn, Card, confirmDialog, PageHead, toast } from '../ui'

function Section({ icon: Icon, title, children }: { icon: typeof Store; title: string; children: React.ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-[18px]" /></span>
        <h2 className="text-sm font-bold">{title}</h2>
      </div>
      {children}
    </Card>
  )
}

export default function Settings() {
  const t = useT()
  const { lang, setLang } = useLang()
  const online = useOnline()
  const file = useRef<HTMLInputElement>(null)

  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `ka-traders-backup-${today()}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast(t('backupDownloaded'))
  }
  const restore = async (f?: File) => {
    if (!f || !(await confirmDialog({ title: t('restoreBackup'), text: t('confirmRestore'), yes: t('restoreBackup'), no: t('cancel'), danger: true }))) return
    try { await importBackup(await f.text()); toast(t('restoreDone')) } catch { toast(t('restoreFailed'), 'error') }
  }
  const reset = async () => {
    if (!(await confirmDialog({ title: t('resetData'), text: t('confirmReset'), yes: t('resetData'), no: t('cancel'), danger: true }))) return
    await resetToSeed()
    toast(t('resetDone'))
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHead title={t('settings')} />

      <Section icon={Languages} title={t('language')}>
        <div className="grid grid-cols-2 gap-2">
          <Btn variant={lang === 'en' ? 'primary' : 'ghost'} onClick={() => setLang('en')}>English</Btn>
          <Btn variant={lang === 'ur' ? 'primary' : 'ghost'} onClick={() => setLang('ur')}>Roman Urdu</Btn>
        </div>
      </Section>

      <Section icon={Store} title={t('business')}>
        <div className="text-sm font-bold">{BUSINESS.name}</div>
        <div className="text-sm text-slate-500">{BUSINESS.address}</div>
        <div className="text-sm text-slate-500">{BUSINESS.phones}</div>
      </Section>

      <Section icon={CloudOff} title={t('syncTitle')}>
        <p className="text-sm text-slate-600">{online ? t('online') : t('offline')} · {t('syncText')}</p>
      </Section>

      <Section icon={Smartphone} title={t('installTitle')}>
        <p className="text-sm text-slate-600">{t('installText')}</p>
      </Section>

      <Section icon={Lock} title={t('closingTitle')}>
        <p className="mb-3 text-sm text-slate-600">{t('closingSub')}</p>
        <Link to="/closing" className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white"><Lock className="size-4" />{t('closeBooks')}</Link>
      </Section>

      <Section icon={Download} title={t('backup')}>
        <p className="mb-3 text-sm text-slate-600">{t('backupText')}</p>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={download}><Download className="size-4" />{t('downloadBackup')}</Btn>
          <Btn variant="ghost" onClick={() => file.current?.click()}><Upload className="size-4" />{t('restoreBackup')}</Btn>
          <Btn variant="danger" onClick={reset}><RotateCcw className="size-4" />{t('resetData')}</Btn>
          <input ref={file} type="file" accept="application/json" className="hidden" onChange={e => { restore(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      </Section>
    </div>
  )
}
