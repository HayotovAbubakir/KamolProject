import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { foldText } from '../lib/projectSearch'

function displayName(user) {
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
}

function matchesUser(user, query) {
  const raw = query.trim().replace(/^#/, '')
  if (!raw) return true
  if (/^\d+$/.test(raw)) {
    if (String(user.publicId || '').includes(raw)) return true
    const digits = String(user.phone || '').replace(/\D/g, '')
    return raw.length >= 3 && digits.includes(raw)
  }
  const needle = foldText(raw)
  const haystack = foldText(
    [user.firstName, user.lastName, user.login, user.phone, user.publicId].filter(Boolean).join(' '),
  )
  return needle.split(/\s+/).every((part) => haystack.includes(part))
}

function userHref(userId) {
  return `/owner/users/${encodeURIComponent(userId)}`
}

export default function OwnerUsers({ users, t }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => users.filter((user) => matchesUser(user, query)), [users, query])

  return (
    <section className="owner-users-panel">
      <div className="owner-users-toolbar">
        <input
          type="search"
          className="owner-users-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('owner.usersSearch')}
          aria-label={t('owner.usersSearch')}
        />
        <span className="owner-users-count">{filtered.length}</span>
      </div>

      {!filtered.length ? (
        <p className="owner-users-empty">{t('owner.usersEmpty')}</p>
      ) : (
        <div className="owner-users-table-wrap">
          <table className="owner-users-table">
            <thead>
              <tr>
                <th>{t('cart.yourId')}</th>
                <th>{t('settings.name')}</th>
                <th>{t('auth.login')}</th>
                <th>{t('auth.phone')}</th>
                <th>{t('owner.userOwned')}</th>
                <th aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => {
                const owned = user.purchases?.length || 0
                const href = userHref(user.id)
                return (
                  <tr
                    key={user.id}
                    className="is-clickable"
                    onClick={(event) => {
                      if (event.target.closest('a')) return
                      navigate(href)
                    }}
                  >
                    <td>
                      <span className="owner-user-id-pill">#{user.publicId || '—'}</span>
                    </td>
                    <td>
                      <strong>{displayName(user)}</strong>
                    </td>
                    <td>{user.login}</td>
                    <td>{user.phone || '—'}</td>
                    <td>{owned}</td>
                    <td className="owner-users-open">
                      <Link to={href} className="btn btn-secondary">
                        {t('owner.openUser')}
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
