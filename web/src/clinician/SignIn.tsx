import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { BrandMark, ErrorBox, LanguageSwitch } from '../components/ui'
import { config } from '../config'
import { useT } from '../i18n'

export function SignIn() {
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(() => api.signInWithPassword(email.trim(), password))
  }
  const sendLink = () =>
    void run(async () => {
      await api.signInWithMagicLink(email.trim())
      setSent(true)
    })

  return (
    <div className="auth">
      <aside className="auth__brand" aria-hidden="true">
        <div className="auth__brand-inner">
          <div className="brand brand--light">
            <BrandMark size={40} />
            <span className="brand__name">{t('common.appName')}</span>
          </div>
          <p className="auth__tagline">{t('clinician.signIn.tagline')}</p>
          <ul className="auth__points">
            <li>{t('clinician.signIn.point1')}</li>
            <li>{t('clinician.signIn.point2')}</li>
            <li>{t('clinician.signIn.point3')}</li>
          </ul>
          <span className="auth__note">{t('clinician.signIn.note')}</span>
        </div>
      </aside>

      <main className="auth__main" id="main">
        <div className="auth__lang">
          <LanguageSwitch />
        </div>
        <div className="auth__card">
          <div className="brand auth__mobile-brand">
            <BrandMark size={32} />
            <span className="brand__name">{t('common.appName')}</span>
          </div>
          <h1 className="auth__title">{t('clinician.signIn.title')}</h1>

          {sent ? (
            <div className="auth__sent" role="status">
              <div className="auth__sent-icon" aria-hidden="true">✉</div>
              <p>{t('clinician.signIn.sent')}</p>
              <button type="button" className="btn btn--ghost btn--block" onClick={() => setSent(false)}>
                {t('clinician.signIn.back')}
              </button>
            </div>
          ) : (
            <>
              <p className="auth__subtitle">{t('clinician.signIn.subtitle')}</p>
              {error ? <ErrorBox error={error} /> : null}
              <form onSubmit={submit}>
                <label className="field">
                  <span className="field__label">{t('clinician.signIn.email')}</span>
                  <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" inputMode="email" />
                </label>
                <label className="field">
                  <span className="field__label">{t('clinician.signIn.password')}</span>
                  <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                </label>
                <button type="submit" className="btn btn--primary btn--block" disabled={busy || !email || !password}>
                  {t('clinician.signIn.signInPassword')}
                </button>
              </form>
              <div className="auth__divider">
                <span>{t('clinician.signIn.or')}</span>
              </div>
              <button type="button" className="btn btn--block" onClick={sendLink} disabled={busy || !email}>
                {t('clinician.signIn.sendLink')}
              </button>
              {config.mock && (
                <button type="button" className="btn btn--ghost btn--block" style={{ marginTop: 8 }} onClick={() => void run(() => api.signInAsDemo())} disabled={busy}>
                  {t('clinician.signIn.demo')}
                </button>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
