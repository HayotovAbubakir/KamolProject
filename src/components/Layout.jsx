import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import AuthModal from './AuthModal'
import ToastHost from './ToastHost'

export default function Layout() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    const bar = document.querySelector('.scroll-progress span')
    if (!bar) return undefined

    const onScroll = () => {
      const doc = document.documentElement
      const max = doc.scrollHeight - doc.clientHeight
      const progress = max > 0 ? (doc.scrollTop / max) * 100 : 0
      bar.style.width = `${progress}%`
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.pathname])

  return (
    <div className="site-shell">
      <div className="scroll-progress" aria-hidden="true">
        <span />
      </div>
      <Navbar />
      <main className="site-main">
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <Footer />
      <AuthModal />
      <ToastHost />
    </div>
  )
}
