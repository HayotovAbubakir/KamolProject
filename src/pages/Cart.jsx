import { Link } from 'react-router-dom'
import { useState } from 'react'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

export default function Cart() {
  const {
    cartItems,
    updateQuantity,
    removeItem,
    checkout,
    clearCart,
    locale,
    t,
    isAuthenticated,
    openAuth,
  } = useApp()
  const copy = getPageContent(locale, 'cart')
  const [done, setDone] = useState(false)

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const isEmpty = cartItems.length === 0

  const onCheckout = async () => {
    const result = await checkout()
    if (result.ok) setDone(true)
    else if (result.error === 'auth') openAuth('login')
  }

  return (
    <div className="container page-hero">
      <Reveal>
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
        <p>{copy.intro}</p>
      </Reveal>

      {done ? (
        <Reveal>
          <div className="cart-empty">
            <h2>{t('cart.checkoutDone')}</h2>
            <p>{t('toast.checkout')}</p>
            <div className="inline-actions">
              <Link to="/projects" className="btn btn-primary">{copy.explore}</Link>
              <button type="button" className="btn btn-secondary" onClick={() => setDone(false)}>
                OK
              </button>
            </div>
          </div>
        </Reveal>
      ) : !isAuthenticated ? (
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
                  {cartItems.map((item) => (
                    <article key={item.id} className="cart-item">
                      <div className="cart-thumb" aria-hidden="true">
                        <ProjectVisual tone={item.tone || 'teal'} />
                      </div>
                      <div>
                        <h3>{item.name}</h3>
                        <p className="price">{formatMoney(item.price)} {copy.each}</p>
                        {item.meta ? <p className="price">{item.meta}</p> : null}
                        <div className="cart-qty" aria-label={`Quantity for ${item.name}`}>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="cart-item-side">
                        <strong>{formatMoney(item.price * item.quantity)}</strong>
                        <button
                          type="button"
                          className="cart-remove"
                          onClick={() => removeItem(item.id)}
                        >
                          {copy.remove}
                        </button>
                      </div>
                    </article>
                  ))}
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
                  <button type="button" className="btn btn-primary btn-block" onClick={onCheckout}>
                    {copy.checkout}
                  </button>
                  <button type="button" className="btn btn-secondary btn-block" onClick={clearCart}>
                    {copy.remove}
                  </button>
                </aside>
              </Reveal>
            </>
          )}
        </div>
      )}
    </div>
  )
}
