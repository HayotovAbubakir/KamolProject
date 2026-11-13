import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import Spinner from './Spinner'

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

export default function TelegramPurchaseRequests({ projectId = '', refreshKey = 0, compact = false }) {
  const { t, isAuthenticated, isOwner, showToast } = useApp()
  const [requests, setRequests] = useState([])
  const [claiming, setClaiming] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await api.getTelegramRequests()
      setRequests(Array.isArray(data.requests) ? data.requests : [])
    } catch {
      setRequests([])
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated || isOwner) return undefined
    let alive = true
    api.getTelegramRequests()
      .then((data) => {
        if (alive) setRequests(Array.isArray(data.requests) ? data.requests : [])
      })
      .catch(() => {
        if (alive) setRequests([])
      })
    return () => {
      alive = false
    }
  }, [isAuthenticated, isOwner, refreshKey])

  const visible = projectId
    ? requests.filter((request) => request.items.some((item) => item.projectId === projectId))
    : requests
  if (!isAuthenticated || isOwner || !visible.length) return null

  const claim = async (orderId) => {
    setClaiming(orderId)
    try {
      await api.claimTelegramPayment(orderId)
      showToast?.(t('tgreq.paidDone'))
      await load()
    } catch {
      showToast?.(t('tgreq.paidFailed'), 'error')
    } finally {
      setClaiming('')
    }
  }

  return (
    <div className={`tg-requests${compact ? ' is-compact' : ''}`}>
      {visible.map((request) => {
        const claimed = request.status === 'payment_claimed'
        return (
          <section
            key={request.orderId}
            className={`tg-request${claimed ? ' is-claimed' : ''}`}
            aria-live="polite"
          >
            <div className="tg-request-head">
              <span className="tg-request-kicker">{t('tgreq.kicker')}</span>
              <span className="tg-request-order">
                {t('tgreq.order')} #{request.orderId.slice(-8).toUpperCase()}
              </span>
            </div>
            <div className="tg-request-status">
              <span className="tg-request-dot" aria-hidden="true" />
              <div>
                <strong>{claimed ? t('tgreq.statusClaimed') : t('tgreq.statusRequested')}</strong>
                <p>{claimed ? t('tgreq.statusClaimedText') : t('tgreq.statusRequestedText')}</p>
              </div>
            </div>
            <ul className="tg-request-items">
              {(compact ? [] : request.items).map((item) => (
                <li key={item.projectId}>
                  <Link to={`/projects/${encodeURIComponent(item.projectId)}`}>{item.name}</Link>
                  <span>{formatMoney(item.price)}</span>
                </li>
              ))}
            </ul>
            <div className="tg-request-actions">
              {!claimed ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => claim(request.orderId)}
                  disabled={Boolean(claiming)}
                >
                  {claiming === request.orderId ? <Spinner /> : null}
                  {t('tgreq.paid')}
                </button>
              ) : null}
              {!compact ? (
                <Link to="/messages" className="btn btn-secondary">
                  {t('tgreq.openChat')}
                </Link>
              ) : null}
            </div>
          </section>
        )
      })}
    </div>
  )
}
