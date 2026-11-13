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

function requestStage(request) {
  if (request.status === 'payment_claimed') return 'claimed'
  if (request.rejected) return 'rejected'
  return request.detailsSent ? 'details' : 'waiting'
}

const STAGE_COPY = {
  waiting: ['tgreq.statusRequested', 'tgreq.statusRequestedText'],
  details: ['tgreq.statusDetails', 'tgreq.statusDetailsText'],
  rejected: ['tgreq.statusRejected', 'tgreq.statusRejectedText'],
  claimed: ['tgreq.statusClaimed', 'tgreq.statusClaimedText'],
}

const CLAIMABLE = new Set(['details', 'rejected'])

export default function TelegramPurchaseRequests({
  projectId = '',
  refreshKey = 0,
  compact = false,
  onOpenChange,
}) {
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

  const hasOpen = requests.length > 0
  useEffect(() => {
    if (!hasOpen) return undefined
    const tick = () => {
      if (document.visibilityState === 'visible') void load()
    }
    const timer = window.setInterval(tick, 6000)
    return () => window.clearInterval(timer)
  }, [hasOpen, load])

  const visible = projectId
    ? requests.filter((request) => request.items.some((item) => item.projectId === projectId))
    : requests
  const hasVisible = isAuthenticated && !isOwner && visible.length > 0
  useEffect(() => {
    onOpenChange?.(hasVisible)
  }, [hasVisible, onOpenChange])
  if (!hasVisible) return null

  const claim = async (orderId) => {
    setClaiming(orderId)
    try {
      await api.claimTelegramPayment(orderId)
      showToast?.(t('tgreq.paidDone'))
    } catch (err) {
      showToast?.(
        err?.code === 'awaiting_details' ? t('tgreq.awaitingDetails') : t('tgreq.paidFailed'),
        'error',
      )
    } finally {
      await load()
      setClaiming('')
    }
  }

  const claimButton = (request, className) => (
    <button
      type="button"
      className={className}
      onClick={() => claim(request.orderId)}
      disabled={Boolean(claiming)}
    >
      {claiming === request.orderId ? <Spinner /> : null}
      {t('tgreq.paid')}
    </button>
  )

  if (compact) {
    return (
      <div className="tg-pinned-list">
        {visible.map((request) => {
          const stage = requestStage(request)
          return (
            <section
              key={request.orderId}
              className={`tg-pinned is-${stage}`}
              aria-live="polite"
            >
              <span className="tg-request-dot" aria-hidden="true" />
              <div className="tg-pinned-copy">
                <strong>{t(STAGE_COPY[stage][0])}</strong>
                <small>{request.items.map((item) => item.name).join(', ')}</small>
              </div>
              {CLAIMABLE.has(stage) ? claimButton(request, 'tg-pinned-action') : null}
            </section>
          )
        })}
      </div>
    )
  }

  return (
    <div className="tg-requests">
      {visible.map((request) => {
        const stage = requestStage(request)
        return (
          <section
            key={request.orderId}
            className={`tg-request is-${stage}`}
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
                <strong>{t(STAGE_COPY[stage][0])}</strong>
                <p>{t(STAGE_COPY[stage][1])}</p>
              </div>
            </div>
            <ul className="tg-request-items">
              {request.items.map((item) => (
                <li key={item.projectId}>
                  <Link to={`/projects/${encodeURIComponent(item.projectId)}`}>{item.name}</Link>
                  <span>{formatMoney(item.price)}</span>
                </li>
              ))}
            </ul>
            <div className="tg-request-actions">
              {CLAIMABLE.has(stage) ? claimButton(request, 'btn btn-primary') : null}
              <Link to="/messages" className="btn btn-secondary">
                {t('tgreq.openChat')}
              </Link>
            </div>
          </section>
        )
      })}
    </div>
  )
}
