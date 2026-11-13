import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import ModalPortal from '../components/ModalPortal'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'
import Spinner from '../components/Spinner'
import TelegramPurchaseRequests from '../components/TelegramPurchaseRequests'

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

function isCatalogItem(id) {
  return Boolean(id) && !String(id).startsWith('service-')
}

const CARD_CHECKOUT_ENABLED = false

const SALES_PHONES = [
  { tel: '+998912017174', label: '+998 91 201 71 74' },
  { tel: '+998993677174', label: '+998 99 367 71 74' },
]

const PAY_CARDS = [
  { id: 'humo', labelKey: 'cart.cardHumo', provider: 'click' },
  { id: 'uzcard', labelKey: 'cart.cardUzcard', provider: 'click' },
  { id: 'visa', labelKey: 'cart.cardVisa', provider: 'lemonsqueezy' },
  { id: 'mastercard', labelKey: 'cart.cardMastercard', provider: 'lemonsqueezy' },
]

export default function Cart() {
  const {
    cartItems,
    removeItem,
    checkout,
    clearCart,
    locale,
    t,
    isAuthenticated,
    openAuth,
    projects,
    user,
    isOwner,
  } = useApp()
  const copy = getPageContent(locale, 'cart')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [paying, setPaying] = useState('')
  const [payOpen, setPayOpen] = useState(false)
  const [requestSent, setRequestSent] = useState(false)
  const [requestsVersion, setRequestsVersion] = useState(0)
  const [pendingRemove, setPendingRemove] = useState(null)
  const [deleteWait, setDeleteWait] = useState(3)
  const deleteTimerRef = useRef(null)
  const canceled = searchParams.get('canceled') === '1'

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const isEmpty = cartItems.length === 0

  const stopDeleteWait = () => {
    if (deleteTimerRef.current) {
      window.clearInterval(deleteTimerRef.current)
      deleteTimerRef.current = null
    }
  }

  const prepareRemove = (payload) => {
    stopDeleteWait()
    setPendingRemove(payload)
    setDeleteWait(3)
    deleteTimerRef.current = window.setInterval(() => {
      setDeleteWait((current) => {
        const next = Math.max(0, current - 1)
        if (next === 0) {
          stopDeleteWait()
        }
        return next
      })
    }, 1000)
  }

  useEffect(() => {
    return () => stopDeleteWait()
  }, [])

  useEffect(() => {
    if (!pendingRemove && !payOpen && !requestSent) return undefined
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (paying) return
      setPendingRemove(null)
      setPayOpen(false)
      setRequestSent(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [pendingRemove, payOpen, paying, requestSent])

  if (isOwner) return <Navigate to="/owner" replace />

  const coverFor = (item) =>
    item.coverImage || projects.find((project) => project.id === item.id)?.coverImage || ''

  const onCheckout = async (provider) => {
    setPaying(provider)
    try {
      const result = await checkout(provider)
      if (!result.ok && result.error === 'auth') openAuth('login')
      if (result.ok && result.requested) setRequestSent(true)
      if (provider === 'telegram') setRequestsVersion((version) => version + 1)
    } finally {
      setPaying('')
    }
  }

  const openItem = (item, event) => {
    if (event.target.closest('a, button')) return
    if (!isCatalogItem(item.id)) return
    navigate(`/projects/${encodeURIComponent(item.id)}`)
  }

  return (
    <div className="container page-hero">
      <Reveal>
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
      </Reveal>

      {canceled ? (
        <Reveal>
          <div className="cart-empty">
            <h2>{t('cart.canceledTitle')}</h2>
            <p>{t('cart.canceledCopy')}</p>
          </div>
        </Reveal>
      ) : null}

      {isAuthenticated ? <TelegramPurchaseRequests refreshKey={requestsVersion} /> : null}

      {!isAuthenticated ? (
        <Reveal>
          <div className="cart-empty">
            <h2>{copy.title}</h2>
            <p>{t('toast.needAuth')}</p>
            <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
              {t('nav.signIn')}
            </button>
          </div>
        </Reveal>
      ) : (
        <div className="cart-layout">
          {isEmpty ? (
            <Reveal>
              <div className="cart-empty">
                <div className="cart-empty-icon" aria-hidden="true">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M4 6h2l1.4 9.2a2 2 0 0 0 2 1.7h7.8a2 2 0 0 0 2-1.6L21 8H7"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h2>{copy.emptyTitle}</h2>
                <p>{copy.emptyCopy}</p>
                <Link to="/projects" className="btn btn-primary">
                  {copy.explore}
                </Link>
              </div>
            </Reveal>
          ) : (
            <>
              <Reveal>
                <div className="cart-list">
                  {cartItems.map((item) => {
                    const cover = coverFor(item)
                    const canOpen = isCatalogItem(item.id)
                    const project = projects.find((entry) => entry.id === item.id)
                    return (
                    <article
                      key={item.id}
                      className={`cart-item${canOpen ? ' is-clickable' : ''}`}
                      onClick={(event) => openItem(item, event)}
                    >
                      <div className="cart-thumb" aria-hidden="true">
                        {cover ? (
                          <img src={cover} alt="" draggable="false" />
                        ) : (
                          <ProjectVisual tone={item.tone || 'teal'} />
                        )}
                      </div>
                      <div>
                        <h3>{item.name}</h3>
                        <p className="price">{formatMoney(item.price)} {copy.each}</p>
                        {project?.projectCode ? (
                          <p className="price">{t('cart.projectId')} #{project.projectCode}</p>
                        ) : null}
                        {item.meta ? <p className="price">{item.meta}</p> : null}
                      </div>
                      <div className="cart-item-side">
                        <strong>{formatMoney(item.price * item.quantity)}</strong>
                        <button
                          type="button"
                          className="cart-remove"
                          aria-label={copy.remove}
                          title={copy.remove}
                          onClick={() => prepareRemove({ id: item.id, name: item.name })}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                              d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                          </svg>
                        </button>
                      </div>
                    </article>
                    )
                  })}
                </div>
              </Reveal>

              <Reveal delay={1}>
                <aside className="cart-summary">
                  <h2>{copy.summary}</h2>
                  <div className="cart-row">
                    <span>{copy.subtotal}</span>
                    <span>{formatMoney(subtotal)}</span>
                  </div>
                  <div className="cart-row total">
                    <span>{copy.total}</span>
                    <span>{formatMoney(subtotal)}</span>
                  </div>

                  {CARD_CHECKOUT_ENABLED ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-block"
                      onClick={() => setPayOpen(true)}
                      disabled={Boolean(paying)}
                    >
                      {paying ? (
                        <>
                          <Spinner />
                          {t('cart.paying')}
                        </>
                      ) : (
                        t('cart.payGo')
                      )}
                    </button>
                  ) : (
                    <div className="cart-call">
                      <h3>{t('cart.callTitle')}</h3>
                      {user?.publicId ? (
                        <div className="cart-call-id">
                          <span>{t('cart.yourId')}</span>
                          <strong>#{user.publicId}</strong>
                        </div>
                      ) : null}
                      <div className="cart-call-ways">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => onCheckout('telegram')}
                          disabled={Boolean(paying)}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                              d="M21 5 3 11.5l6.2 2.2L17 8l-6.2 7.6L15.5 21 21 5Z"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinejoin="round"
                            />
                          </svg>
                          {paying === 'telegram' ? <Spinner /> : null}
                          {t('cart.viaTelegram')}
                        </button>
                        <Link to={isOwner ? '/owner?tab=chat' : '/messages'} className="btn btn-secondary">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                              d="M4 6h16v12H7l-3 3V6Z"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinejoin="round"
                            />
                          </svg>
                          {t('cart.viaChat')}
                        </Link>
                      </div>
                      <div className="cart-call-phones">
                        {SALES_PHONES.map((phone) => (
                          <a key={phone.tel} href={`tel:${phone.tel}`}>
                            {phone.label}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-block"
                    onClick={() => prepareRemove({ id: 'all', name: '' })}
                  >
                    {t('cart.clear')}
                  </button>
                </aside>
              </Reveal>
            </>
          )}
        </div>
      )}

      {payOpen ? (
        <ModalPortal>
          <div
            className="modal-backdrop confirm-backdrop"
            onClick={() => {
              if (!paying) setPayOpen(false)
            }}
          >
            <div
              className="confirm-dialog pay-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cart-pay-title"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id="cart-pay-title">{t('cart.payGo')}</h2>
              <p>{t('cart.choosePay')}</p>
              <div className="pay-card-grid">
                {PAY_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="pay-card-btn"
                    disabled={Boolean(paying)}
                    onClick={() => onCheckout(card.provider)}
                  >
                    {paying === card.provider ? <Spinner /> : null}
                    <strong>{t(card.labelKey)}</strong>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-block"
                disabled={Boolean(paying)}
                onClick={() => setPayOpen(false)}
              >
                {t('owner.dismiss')}
              </button>
            </div>
          </div>
        </ModalPortal>
      ) : null}

      {requestSent ? (
        <ModalPortal>
          <div className="modal-backdrop confirm-backdrop" onClick={() => setRequestSent(false)}>
            <div
              className="confirm-dialog tg-sent-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="tg-sent-title"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="tg-sent-mark" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                  <path d="m5 12.5 4.2 4.2L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <h2 id="tg-sent-title">{t('tgreq.sentTitle')}</h2>
              <p>{t('tgreq.sentText')}</p>
              <div className="confirm-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setRequestSent(false)}>
                  {t('tgreq.close')}
                </button>
                <Link to="/messages" className="btn btn-primary">
                  {t('tgreq.openChat')}
                </Link>
              </div>
            </div>
          </div>
        </ModalPortal>
      ) : null}

      {pendingRemove ? (
        <ModalPortal>
        <div
          className="modal-backdrop confirm-backdrop"
          onClick={() => {
            stopDeleteWait()
            setPendingRemove(null)
          }}
        >
          <div
            className="confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-remove-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="confirm-icon" aria-hidden="true">
              !
            </span>
            <h2 id="cart-remove-title">
              {pendingRemove.id === 'all' ? t('cart.clear') : t('cart.removeTitle')}
            </h2>
            <p>
              {pendingRemove.id === 'all' ? t('cart.clearConfirm') : t('cart.removeConfirm')}
              {pendingRemove.name ? (
                <>
                  {' '}
                  <strong>{pendingRemove.name}</strong>
                </>
              ) : null}
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  stopDeleteWait()
                  setPendingRemove(null)
                }}
              >
                {t('owner.dismiss')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleteWait > 0}
                onClick={async () => {
                  stopDeleteWait()
                  if (pendingRemove.id === 'all') await clearCart()
                  else await removeItem(pendingRemove.id)
                  setPendingRemove(null)
                }}
              >
                {deleteWait > 0
                  ? `${t('owner.deleteYes')} (${deleteWait})`
                  : t('owner.deleteYes')}
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      ) : null}
    </div>
  )
}
