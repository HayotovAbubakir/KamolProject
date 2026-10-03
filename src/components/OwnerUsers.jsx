import { useMemo, useState } from 'react'
import SelectMenu from './SelectMenu'
import Spinner from './Spinner'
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

function UserCard({ user, projects, onGrant, onAskRevoke, onMessage, t }) {
  const [pick, setPick] = useState('')
  const [granting, setGranting] = useState(false)
  const owned = user.purchases || []
  const ownedIds = new Set(owned.map((item) => item.projectId))
  const options = projects
    .filter((project) => !ownedIds.has(project.id))
    .map((project) => ({ value: project.id, label: project.name }))

  const submit = async () => {
    if (!pick) return
    setGranting(true)
    const result = await onGrant(user.id, pick)
    setGranting(false)
    if (result?.ok) setPick('')
  }

  return (
    <article className="owner-user-card">
      <header>
        <span className="owner-user-id">#{user.publicId || '—'}</span>
        <div>
          <strong>{displayName(user)}</strong>
          <small>
            {user.login}
            {user.phone ? ` · ${user.phone}` : ''}
          </small>
        </div>
        <button type="button" className="btn btn-secondary owner-user-chat" onClick={() => onMessage(user.id)}>
          {t('owner.userChat')}
        </button>
      </header>

      <div className="owner-user-owned">
        <span>{t('owner.userOwned')}</span>
        {owned.length ? (
          <ul>
            {owned.map((item) => {
              const project = projects.find((entry) => entry.id === item.projectId)
              const name = project?.name || item.projectId
              return (
                <li key={item.projectId}>
                  <span>{name}</span>
                  <button
                    type="button"
                    aria-label={t('owner.revokeTitle')}
                    title={t('owner.revokeTitle')}
                    onClick={() => onAskRevoke(user, item.projectId, name)}
                  >
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p>{t('owner.userNoOwned')}</p>
        )}
      </div>

      <div className="owner-user-grant">
        <SelectMenu
          value={pick}
          onChange={setPick}
          options={options}
          placeholder={t('owner.grantPick')}
          disabled={!options.length || granting}
          aria-label={t('owner.grantPick')}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={!pick || granting}
          onClick={submit}
        >
          {granting ? <Spinner /> : null}
          {t('owner.grantBtn')}
        </button>
      </div>

      {user.createdAt ? (
        <small className="owner-user-joined">
          {t('owner.userJoined')}: {new Date(user.createdAt).toLocaleDateString()}
        </small>
      ) : null}
    </article>
  )
}

export default function OwnerUsers({ users, projects, onGrant, onAskRevoke, onMessage, t }) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => users.filter((user) => matchesUser(user, query)), [users, query])

  return (
    <section className="owner-users">
      <div className="owner-users-head">
        <h2>
          {t('owner.usersTitle')} <small>{users.length} {t('owner.usersCount')}</small>
        </h2>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('owner.usersSearch')}
          aria-label={t('owner.usersSearch')}
        />
      </div>

      {!filtered.length ? (
        <p className="owner-users-empty">{t('owner.usersEmpty')}</p>
      ) : (
        <div className="owner-users-grid">
          {filtered.map((user) => (
            <UserCard
              key={user.id}
              user={user}
              projects={projects}
              onGrant={onGrant}
              onAskRevoke={onAskRevoke}
              onMessage={onMessage}
              t={t}
            />
          ))}
        </div>
      )}
    </section>
  )
}
