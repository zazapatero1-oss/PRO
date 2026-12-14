import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { ErrorBox, Loading } from '../components/ui'
import { config } from '../config'
import { DIAGNOSIS_CATALOG, diagnosisLabel } from '../data/diagnosisCatalog'
import { useT } from '../i18n'
import type { ParticipantListItem, SessionStatus } from '../types'

type Filter = 'all' | 'completed' | 'inProgress' | 'attention'

const IN_PROGRESS: ReadonlySet<SessionStatus> = new Set(['intake', 'consented', 'active', 'wrapping-up', 'summary-review'])

function matches(filter: Filter, item: ParticipantListItem): boolean {
  const s = item.last_session_status
  switch (filter) {
    case 'all':
      return true
    case 'completed':
      return s === 'completed'
    case 'inProgress':
      return s !== null && IN_PROGRESS.has(s)
    case 'attention':
      return item.flag_count > 0 || s === 'safety-halted'
  }
}

function statusTone(s: SessionStatus): string {
  if (s === 'completed') return 'ok'
  if (s === 'safety-halted') return 'danger'
  if (s === 'abandoned') return 'muted'
  if (s === 'intake' || s === 'consented') return 'neutral'
  return 'info'
}

function initials(name: string, fallback: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return fallback.slice(-2)
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

function hue(seed: string): number {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

export function ParticipantsList() {
  const { t, lang } = useT()
  const navigate = useNavigate()
  const [items, setItems] = useState<ParticipantListItem[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, completed: 0, inProgress: 0, attention: 0 }
    for (const it of items ?? []) for (const f of Object.keys(c) as Filter[]) if (matches(f, it)) c[f]++
    return c
  }, [items])

  const shown = useMemo(() => {
    if (!items) return null
    const q = query.trim().toLowerCase()
    return items.filter((it) => {
      if (!matches(filter, it)) return false
      if (!q) return true
      const p = it.participant
      const dx = diagnosisLabel(DIAGNOSIS_CATALOG.find((d) => d.code === p.diagnosis_code), lang) || p.diagnosis_code
      return [p.study_id, p.display_name, dx, p.diagnosis_text ?? ''].some((v) => v.toLowerCase().includes(q))
    })
  }, [items, query, filter, lang])

  const load = useCallback(() => {
    setError(null)
    api.listParticipants().then(setItems).catch(setError)
  }, [])
  useEffect(load, [load])

  const reset = () => {
    const a = api as unknown as { reset?: () => void }
    a.reset?.()
    load()
  }

  const when = (iso: string) => {
    const d = new Date(iso)
    const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
    if (days <= 0) return t('clinician.participants.today')
    if (days === 1) return t('clinician.participants.yesterday')
    if (days < 7) return t('clinician.participants.daysAgo', { n: days })
    return d.toLocaleDateString(lang, { month: 'short', day: 'numeric', year: 'numeric' })
  }

  const stats: { key: Filter; label: string; tone: string }[] = [
    { key: 'all', label: t('clinician.participants.statTotal'), tone: 'primary' },
    { key: 'completed', label: t('clinician.participants.statCompleted'), tone: 'ok' },
    { key: 'inProgress', label: t('clinician.participants.statInProgress'), tone: 'info' },
    { key: 'attention', label: t('clinician.participants.statAttention'), tone: 'danger' },
  ]

  return (
    <main className="page page--wide" id="main">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">{t('clinician.participants.title')}</h1>
          {items && <p className="page-head__sub">{t('clinician.participants.subtitle', { n: items.length })}</p>}
        </div>
        <div className="row">
          {config.mock && (
            <button type="button" className="btn btn--sm" onClick={reset}>
              {t('clinician.participants.resetDemo')}
            </button>
          )}
          <Link to="/clinician/participant/new" className="btn btn--primary">
            <span aria-hidden="true">＋</span> {t('clinician.participants.newParticipant')}
          </Link>
        </div>
      </div>

      {error ? <ErrorBox error={error} onRetry={load} /> : null}
      {!items && !error && <Loading />}
      {items && items.length === 0 && <div className="empty card">{t('clinician.participants.empty')}</div>}

      {items && items.length > 0 && (
        <>
          <div className="stats" role="group" aria-label={t('clinician.participants.title')}>
            {stats.map((s) => (
              <button
                key={s.key}
                type="button"
                className={`stat stat--${s.tone}`}
                aria-pressed={filter === s.key}
                onClick={() => setFilter(filter === s.key && s.key !== 'all' ? 'all' : s.key)}
              >
                <span className="stat__value">{counts[s.key]}</span>
                <span className="stat__label">{s.label}</span>
              </button>
            ))}
          </div>

          <div className="search">
            <svg className="search__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="1.8" fill="none" />
              <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              className="input search__input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('clinician.participants.search')}
              aria-label={t('clinician.participants.search')}
            />
          </div>

          {shown && shown.length === 0 && (
            <div className="empty card">
              <p>{t('clinician.participants.noMatches')}</p>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setQuery('')
                  setFilter('all')
                }}
              >
                {t('clinician.participants.showAll')}
              </button>
            </div>
          )}

          {shown && shown.length > 0 && (
            <div className="card card--flush table-wrap">
              <table className="table table--people">
                <thead>
                  <tr>
                    <th>{t('clinician.participants.participant')}</th>
                    <th>{t('clinician.participants.diagnosis')}</th>
                    <th>{t('clinician.participants.timepoints')}</th>
                    <th>{t('clinician.participants.lastStatus')}</th>
                    <th>{t('clinician.participants.lastActivity')}</th>
                    <th className="num">{t('clinician.participants.flags')}</th>
                    <th aria-hidden="true" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map(({ participant: p, timepoints_completed, last_session_status, last_session_at, flag_count }) => {
                    const dx = DIAGNOSIS_CATALOG.find((d) => d.code === p.diagnosis_code)
                    return (
                      <tr key={p.id} className="clickable" onClick={() => navigate(`/clinician/participant/${p.id}`)}>
                        <td>
                          <div className="person">
                            <span className="avatar" style={{ '--h': hue(p.study_id) } as CSSProperties} aria-hidden="true">
                              {initials(p.display_name, p.study_id)}
                            </span>
                            <div>
                              <div className="person__id">
                                <Link to={`/clinician/participant/${p.id}`} onClick={(e) => e.stopPropagation()}>
                                  {p.study_id}
                                </Link>
                                {p.is_demo && <span className="badge badge--soft">{t('clinician.participants.demo')}</span>}
                              </div>
                              <div className="person__meta">
                                {p.display_name} · {t(`enum.language.${p.preferred_language}`)} · {t(`enum.ageBand.${p.age_band}`)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="dx">{diagnosisLabel(dx, lang) || p.diagnosis_code}</td>
                        <td>
                          {timepoints_completed.length === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            <div className="chips">
                              {timepoints_completed.map((tp) => (
                                <span key={tp} className="badge badge--soft">
                                  {t(`enum.timepoint.${tp}`)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          {last_session_status ? (
                            <span className={`pill pill--${statusTone(last_session_status)}`}>{t(`enum.status.${last_session_status}`)}</span>
                          ) : (
                            <span className="pill pill--muted">{t('clinician.participants.never')}</span>
                          )}
                        </td>
                        <td className="nowrap" title={last_session_at ? new Date(last_session_at).toLocaleString(lang) : undefined}>
                          {last_session_at ? when(last_session_at) : <span className="muted">—</span>}
                        </td>
                        <td className="num">
                          {flag_count > 0 ? <span className="flag-count">⚑ {flag_count}</span> : <span className="muted">—</span>}
                        </td>
                        <td className="chev" aria-hidden="true">
                          ›
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  )
}
