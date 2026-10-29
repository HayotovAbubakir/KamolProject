import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { useApp } from '../context/useApp'
import AccountMenu from './AccountMenu'

const links = [
  { to: '/', label: 'nav.home', end: true },
  { to: '/projects', label: 'nav.projects' },
  { to: '/services', label: 'nav.services' },
  { to: '/about', label: 'nav.about' },
  { to: '/studio', label: 'nav.studio' },
  { to: '/faq', label: 'nav.faq' },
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
  const { cartCount, unreadCount, t, isOwner, isAuthenticated } = useApp()
  const location = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [navVisible, setNavVisible] = useState(true)
  const lastScrollY = useRef(0)
  const overHomeHero = location.pathname === '/' && !scrolled

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const currentY = window.scrollY
        const delta = currentY - lastScrollY.current

        setScrolled((previous) => {
          const next = currentY > 12
          return previous === next ? previous : next
        })

        if (currentY <= 18) {
          setNavVisible((previous) => (previous ? previous : true))
        } else if (Math.abs(delta) > 12) {
          const next = delta < 0
          setNavVisible((previous) => (previous === next ? previous : next))
        }

        lastScrollY.current = currentY
      })
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const navLinks = isOwner
    ? [
        ...links.filter((link) => link.to !== '/contact'),
        { to: '/owner', label: 'nav.owner' },
      ]
    : links

  return (
    <header
      className={`navbar ${scrolled ? 'is-scrolled' : ''} ${
        overHomeHero ? 'is-over-hero' : ''
      } ${!navVisible ? 'is-hidden' : ''}`}
    >
      <div className="navbar-inner">
        <Link to="/" className="brand" aria-label="Kamol Project home">
          <span className="brand-logo-wrap" aria-hidden="true">
            <img className="brand-logo brand-logo-dark" src="/kamol-project-mark.png" alt="" />
            <img className="brand-logo brand-logo-light" src="/kamol-project-mark-light.png" alt="" />
          </span>
          <span className="brand-name">
            Kamol <small>Project</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
            >
              {t(link.label)}
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <NavLink
              to="/notifications"
              className="nav-cart"
              aria-label={`${t('account.notifications')}${unreadCount ? `, ${unreadCount}` : ''}`}
              title={t('account.notifications')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {unreadCount > 0 ? <span className="nav-cart-count">{unreadCount}</span> : null}
            </NavLink>
          ) : null}
          {!isOwner ? (
            <NavLink
              to="/cart"
              className="nav-cart"
              aria-label={`${t('nav.cart')}${cartCount ? `, ${cartCount}` : ''}`}
            >
              <CartIcon />
              {cartCount > 0 ? <span className="nav-cart-count">{cartCount}</span> : null}
            </NavLink>
          ) : null}
          <AccountMenu />
        </div>
      </div>
    </header>
  )
}
