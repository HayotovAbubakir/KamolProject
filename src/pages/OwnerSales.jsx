import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import ActionDialog from '../components/ActionDialog'
import ChatImageViewer from '../components/ChatImageViewer'
import Reveal from '../components/Reveal'
import Spinner from '../components/Spinner'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'

const FILTERS = ['open', 'claimed', 'paid', 'canceled', 'all']

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

function formatNumber(value, digits = 0) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits })
    .format(Number(value) || 0)
    .replace(/\u00a0/g, ' ')
}

function formatDateTime(value, locale) {
  const date = new Date(value || '')
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(locale === 'en' ? 'en-GB' : locale === 'ru' ? 'ru-RU' : 'uz-UZ', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function saleStage(request) {
  if (request.status === 'payment_claimed') return 'claimed'
  if (request.status === 'paid') return 'paid'
  if (request.status === 'canceled') return 'canceled'
  return request.detailsSent ? 'details' : 'waiting'
}

function filterCount(counts, filter) {
  const requested = counts.requested || 0
  const claimed = counts.payment_claimed || 0
  if (filter === 'open') return requested + claimed
  if (filter === 'claimed') return claimed
  if (filter === 'paid') return counts.paid || 0
  if (filter === 'canceled') return counts.canceled || 0
  return Object.values(counts).reduce((sum, value) => sum + Number(value || 0), 0)
}

export default function OwnerSales() {
  const { t, locale, isAuthenticated, isOwner, openAuth, showToast } = useApp()
  const [filter, setFilter] = useState('open')
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [viewing, setViewing] = useState(null)

  const load = useCallback(async () => {
    try {
      const next = await api.ownerTelegramRequests(filter)
      setData(next)
    } catch {
      setData((prev) => prev || { requests: [], counts: {} })
    }
  }, [filter])

  useEffect(() => {
    if (!isOwner) return undefined
    let alive = true
    api.ownerTelegramRequests(filter)
      .then((next) => {
        if (alive) setData(next)
      })
      .catch(() => {
        if (alive) setData({ requests: [], counts: {} })
      })
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 15000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [filter, isOwner, load])

  const closeConfirm = useCallback(() => setConfirm(null), [])
  const closeViewer = useCallback(() => setViewing(null), [])

  const runAction = async (request, action) => {
    setBusy(`${request.orderId}:${action}`)
    try {
      await api.ownerTelegramAction(request.orderId, action)
      showToast?.(t(`sales.done.${action}`))
      setConfirm(null)
    } catch (err) {
      const key = err?.code === 'card_missing' ? 'sales.cardMissing' : 'sales.actionFailed'
      showToast?.(err?.data?.message || t(key), 'error')
    } finally {
      await load()
      setBusy('')
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('sales.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }
  if (!isOwner) return <Navigate to="/" replace />

  const requests = data?.requests || []
  const counts = data?.counts || {}
  const rate = data?.rate
  const card = data?.card

  return (
    <div className="container page-hero owner-page owner-page-wide sales-page">
      <Reveal>
        <span className="section-kicker">{t('account.owner')}</span>
        <h1>{t('sales.title')}</h1>
      </Reveal>

      <div className="sales-facts">
        <div className="sales-fact">
          <span>{t('sales.rate')}</span>
          <strong>{rate ? `1$ = ${formatNumber(rate.rate, 2)} so‘m` : '—'}</strong>
          {rate ? <small>{rate.source}</small> : null}
        </div>
        <div className="sales-fact">
          <span>{t('sales.card')}</span>
          <strong>{card ? card.masked : t('sales.cardNone')}</strong>
          <small>{card?.holder || t('sales.cardHint')}</small>
        </div>
      </div>

      <div className="sales-filters" role="tablist" aria-label={t('sales.title')}>
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={filter === item}
            className={filter === item ? 'is-active' : ''}
            onClick={() => setFilter(item)}
          >
            {t(`sales.filter.${item}`)}
            <em>{filterCount(counts, item)}</em>
          </button>
        ))}
      </div>

      {!data ? (
        <div className="sales-loading"><Spinner /></div>
      ) : !requests.length ? (
        <p className="sales-empty">{t('sales.empty')}</p>
      ) : (
        <ul className="sales-list">
          {requests.map((request) => {
            const stage = saleStage(request)
            const open = request.status === 'requested' || request.status === 'payment_claimed'
            const isBusy = busy.startsWith(`${request.orderId}:`)
            return (
              <li key={request.orderId} className={`sales-card is-${stage}`}>
                <div className="sales-card-head">
                  <span className={`sales-status is-${stage}`}>
                    <i aria-hidden="true" />
                    {t(`sales.stage.${stage}`)}
                  </span>
                  <span className="sales-order">
                    #{request.orderId.slice(-8).toUpperCase()} · {formatDateTime(request.claimedAt || request.createdAt, locale)}
                  </span>
                </div>

                <div className="sales-card-body">
                  <div className="sales-buyer">
                    <strong>{request.userName}</strong>
                    <small>
                      {request.publicId ? `#${request.publicId}` : ''}
                      {request.phone ? ` · ${request.phone}` : ''}
                    </small>
                  </div>
                  <ul className="sales-items">
                    {request.items.map((item) => (
                      <li key={item.projectId}>
                        <Link to={`/projects/${encodeURIComponent(item.projectId)}`}>{item.name}</Link>
                        <span>{formatMoney(item.price)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="sales-total">
                    <span>{t('tgreq.total')}</span>
                    <strong>
                      {request.amountUzs > 0 ? `${formatNumber(request.amountUzs)} so‘m · ` : ''}
                      {formatMoney(request.total)}
                    </strong>
                    {request.rate ? <small>1$ = {formatNumber(request.rate, 2)} so‘m</small> : null}
                  </div>
                  {request.receipt ? (
                    /^image\//.test(request.receipt.mime) ? (
                      <button
                        type="button"
                        className="sales-receipt"
                        onClick={() => setViewing(request.receipt)}
                      >
                        <img src={request.receipt.url} alt="" />
                        <span>{t('sales.receipt')}</span>
                      </button>
                    ) : (
                      <a className="sales-receipt" href={request.receipt.url} target="_blank" rel="noreferrer">
                        <span>{t('sales.receipt')} · {request.receipt.name}</span>
                      </a>
                    )
                  ) : null}
                </div>

                <div className="sales-actions">
                  {open ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={Boolean(busy)}
                      onClick={() => setConfirm({ request, action: 'approve' })}
                    >
                      {t('sales.approve')}
                    </button>
                  ) : null}
                  {request.status === 'payment_claimed' ? (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={Boolean(busy)}
                      onClick={() => runAction(request, 'reject')}
                    >
                      {busy === `${request.orderId}:reject` ? <Spinner /> : null}
                      {t('sales.reject')}
                    </button>
                  ) : null}
                  {request.status === 'requested' ? (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={Boolean(busy)}
                      onClick={() => runAction(request, 'details')}
                    >
                      {busy === `${request.orderId}:details` ? <Spinner /> : null}
                      {request.detailsSent ? t('sales.detailsAgain') : t('sales.details')}
                    </button>
                  ) : null}
                  <Link
                    to={`/owner?tab=chat&user=${encodeURIComponent(request.userId)}`}
                    className="btn btn-secondary"
                  >
                    {t('sales.chat')}
                  </Link>
                  {open ? (
                    <button
                      type="button"
                      className="sales-cancel"
                      disabled={Boolean(busy)}
                      onClick={() => setConfirm({ request, action: 'cancel' })}
                    >
                      {isBusy && busy.endsWith(':cancel') ? <Spinner /> : null}
                      {t('sales.cancel')}
                    </button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {confirm ? (
        <ActionDialog
          title={t(confirm.action === 'approve' ? 'sales.approveTitle' : 'sales.cancelTitle')}
          onClose={closeConfirm}
          busy={Boolean(busy)}
          actions={(
            <>
              <button type="button" className="btn btn-secondary" onClick={closeConfirm} disabled={Boolean(busy)}>
                {t('tgreq.back')}
              </button>
              <button
                type="button"
                className={confirm.action === 'approve' ? 'btn btn-primary' : 'btn btn-danger'}
                onClick={() => runAction(confirm.request, confirm.action)}
                disabled={Boolean(busy)}
              >
                {busy ? <Spinner /> : null}
                {t(confirm.action === 'approve' ? 'sales.approve' : 'sales.cancel')}
              </button>
            </>
          )}
        >
          <div className="action-dialog-summary">
            <span>
              {confirm.request.userName} · {confirm.request.items.map((item) => item.name).join(', ')}
            </span>
            <strong>
              {confirm.request.amountUzs > 0 ? `${formatNumber(confirm.request.amountUzs)} so‘m · ` : ''}
              {formatMoney(confirm.request.total)}
            </strong>
          </div>
          <p className="action-dialog-note">
            {t(confirm.action === 'approve' ? 'sales.approveText' : 'sales.cancelText')}
          </p>
        </ActionDialog>
      ) : null}

      {viewing ? <ChatImageViewer src={viewing.url} name={viewing.name} onClose={closeViewer} /> : null}
    </div>
  )
}
