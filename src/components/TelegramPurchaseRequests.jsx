import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import ActionDialog from './ActionDialog'
import Spinner from './Spinner'

const RECEIPT_LIMIT = 10 * 1024 * 1024

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

function formatUzs(value) {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })
    .format(Number(value) || 0)
    .replace(/\u00a0/g, ' ')} so‘m`
}

function RequestSummary({ request }) {
  return (
    <div className="action-dialog-summary">
      <span>{request.items.map((item) => item.name).join(', ')}</span>
      <strong>
        {request.amountUzs > 0 ? `${formatUzs(request.amountUzs)} · ` : ''}
        {formatMoney(request.total)}
      </strong>
    </div>
  )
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
  const [dialog, setDialog] = useState(null)
  const [receipt, setReceipt] = useState(null)

  const openDialog = (mode, request) => {
    setReceipt(null)
    setDialog({ mode, request })
  }
  const closeDialog = useCallback(() => {
    setDialog(null)
    setReceipt(null)
  }, [])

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

  const claim = async () => {
    if (!dialog) return
    const { orderId } = dialog.request
    if (receipt && receipt.size > RECEIPT_LIMIT) {
      showToast?.(t('tgreq.receiptTooLarge'), 'error')
      return
    }
    setClaiming(orderId)
    try {
      await api.claimTelegramPayment(orderId, receipt)
      showToast?.(t('tgreq.paidDone'))
      closeDialog()
    } catch (err) {
      const key = {
        awaiting_details: 'tgreq.awaitingDetails',
        receipt_type: 'tgreq.receiptType',
        receipt_too_large: 'tgreq.receiptTooLarge',
      }[err?.code] || 'tgreq.paidFailed'
      showToast?.(t(key), 'error')
    } finally {
      await load()
      setClaiming('')
    }
  }

  const cancel = async () => {
    if (!dialog) return
    const { orderId } = dialog.request
    setClaiming(orderId)
    try {
      await api.cancelTelegramRequest(orderId)
      showToast?.(t('tgreq.canceled'))
      closeDialog()
    } catch {
      showToast?.(t('tgreq.cancelFailed'), 'error')
    } finally {
      await load()
      setClaiming('')
    }
  }

  const claimButton = (request, className) => (
    <button
      type="button"
      className={className}
      onClick={() => openDialog('claim', request)}
      disabled={Boolean(claiming)}
    >
      {t('tgreq.paid')}
    </button>
  )

  const busy = Boolean(claiming)
  const dialogNode = dialog ? (
    dialog.mode === 'claim' ? (
      <ActionDialog
        title={t('tgreq.claimTitle')}
        onClose={closeDialog}
        busy={busy}
        actions={(
          <>
            <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>
              {t('tgreq.back')}
            </button>
            <button type="button" className="btn btn-primary" onClick={claim} disabled={busy}>
              {busy ? <Spinner /> : null}
              {t('tgreq.claimSubmit')}
            </button>
          </>
        )}
      >
        <RequestSummary request={dialog.request} />
        <label className={`tg-receipt${receipt ? ' has-file' : ''}`}>
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(event) => setReceipt(event.target.files?.[0] || null)}
            disabled={busy}
          />
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M7 3.5h7.5L19 8v12.5H7z M14.5 3.5V8H19 M10 13h6 M10 16.5h4" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <span>
            <strong>{receipt ? receipt.name : t('tgreq.receiptPick')}</strong>
            <small>{receipt ? t('tgreq.receiptChange') : t('tgreq.receiptHint')}</small>
          </span>
        </label>
      </ActionDialog>
    ) : (
      <ActionDialog
        title={t('tgreq.cancelTitle')}
        onClose={closeDialog}
        busy={busy}
        actions={(
          <>
            <button type="button" className="btn btn-secondary" onClick={closeDialog} disabled={busy}>
              {t('tgreq.back')}
            </button>
            <button type="button" className="btn btn-danger" onClick={cancel} disabled={busy}>
              {busy ? <Spinner /> : null}
              {t('tgreq.cancelConfirm')}
            </button>
          </>
        )}
      >
        <RequestSummary request={dialog.request} />
        <p className="action-dialog-note">{t('tgreq.cancelText')}</p>
      </ActionDialog>
    )
  ) : null

  if (compact) {
    return (
      <div className="tg-pinned-list">
        {dialogNode}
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
      {dialogNode}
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
            {request.amountUzs > 0 ? (
              <div className="tg-request-total">
                <span>{t('tgreq.total')}</span>
                <strong>{formatUzs(request.amountUzs)} · {formatMoney(request.total)}</strong>
              </div>
            ) : null}
            <div className="tg-request-actions">
              {CLAIMABLE.has(stage) ? claimButton(request, 'btn btn-primary') : null}
              <Link to="/messages" className="btn btn-secondary">
                {t('tgreq.openChat')}
              </Link>
              {request.status === 'requested' ? (
                <button
                  type="button"
                  className="tg-request-cancel"
                  onClick={() => openDialog('cancel', request)}
                  disabled={Boolean(claiming)}
                >
                  {t('tgreq.cancel')}
                </button>
              ) : null}
            </div>
          </section>
        )
      })}
    </div>
  )
}
