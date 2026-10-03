import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { useApp } from '../context/useApp'
import AccountMenu from './AccountMenu'

const links = [
  { to: '/', label: 'nav.home', end: true },
  { to: '/projects', label: 'nav.projects' },
  { to: '/about', label: 'nav.about' },
  { to: '/contact', label: 'nav.contact' },
]

function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 6h2l1.4 9.2a2 2 0 0 0 2 1.7h7.8a2 2 0 0 0 2-1.6L21 8H7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="20" r="1.2" fill="currentColor" />
      <circle cx="17" cy="20" r="1.2" fill="currentColor" />
    </svg>
  )
}

export default function Navbar() {
  const {
    openAuth,
    cartCount,
    t,
    isOwner,
    isAuthenticated,
    unreadCount,
    unreadChatCount,
  } = useApp()
  const location = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [navVisible, setNavVisible] = useState(true)
  const lastScrollY = useRef(0)
  const overHomeHero = location.pathname === '/' && !scrolled && !menuOpen

  useEffect(() => {
    const onScroll = () => {
      const currentY = window.scrollY
      const delta = currentY - lastScrollY.current

      setScrolled(currentY > 12)

      if (currentY <= 18) {
        setNavVisible(true)
      } else if (Math.abs(delta) > 6) {
        setNavVisible(delta < 0)
      }

      lastScrollY.current = currentY
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.classList.toggle('modal-open', menuOpen)
    return () => document.body.classList.remove('modal-open')
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  const navLinks = isOwner
    ? [
        ...links.filter((link) => link.to !== '/contact'),
        { to: '/owner', label: 'nav.owner' },
      ]
    : links

  return (
    <header
      className={`navbar ${scrolled || menuOpen ? 'is-scrolled' : ''} ${
        overHomeHero ? 'is-over-hero' : ''
      } ${!navVisible && !menuOpen ? 'is-hidden' : ''}`}
    >
      <div className="navbar-inner">
        <Link to="/" className="brand" aria-label="Kamol Project home" onClick={closeMenu}>
          <span className="brand-logo-wrap" aria-hidden="true">
            <img
              className="brand-logo brand-logo-dark"
              src="/kamol-project-mark.png"
              alt=""
            />
            <img
              className="brand-logo brand-logo-light"
              src="/kamol-project-mark-light.png"
              alt=""
            />
          </span>
          <span className="brand-name">
            Kamol <small>Project</small>
          </span>
        </Link>

        <nav className={`nav-links ${menuOpen ? 'is-open' : ''}`} aria-label="Primary">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
              onClick={closeMenu}
            >
              {t(link.label)}
            </NavLink>
          ))}

          {isAuthenticated ? (
            <div className="mobile-account-links">
              <NavLink to="/purchases" className="nav-link" onClick={closeMenu}>
                {t('account.purchases')}
              </NavLink>
              <NavLink to="/saved" className="nav-link" onClick={closeMenu}>
                {t('account.saved')}
              </NavLink>
              <NavLink
                to={isOwner ? '/owner?tab=chat' : '/messages'}
                className="nav-link"
                onClick={closeMenu}
              >
                {t('account.messages')}
                {unreadChatCount ? <em className="nav-badge">{unreadChatCount}</em> : null}
              </NavLink>
              <NavLink to="/notifications" className="nav-link" onClick={closeMenu}>
                {t('account.notifications')}
                {unreadCount ? <em className="nav-badge">{unreadCount}</em> : null}
              </NavLink>
            </div>
          ) : (
            <button
              type="button"
              className="nav-auth-btn mobile-auth"
              onClick={() => {
                closeMenu()
                openAuth('login')
              }}
            >
              {t('nav.signIn')}
            </button>
          )}
        </nav>

        <div className="nav-actions">
          <NavLink
            to="/cart"
            className="nav-cart"
            aria-label={`${t('nav.cart')}${cartCount ? `, ${cartCount}` : ''}`}
            onClick={closeMenu}
          >
            <CartIcon />
            {cartCount > 0 ? <span className="nav-cart-count">{cartCount}</span> : null}
          </NavLink>
          <AccountMenu overHero={overHomeHero} />
          <button
            type="button"
            className={`nav-toggle ${menuOpen ? 'is-open' : ''}`}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
          </button>
        </div>
      </div>
    </header>
  )
}
