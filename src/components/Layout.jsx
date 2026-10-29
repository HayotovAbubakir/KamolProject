import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import MobileDock from './MobileDock'
import Footer from './Footer'
import AuthModal from './AuthModal'
import ProfileCompleteModal from './ProfileCompleteModal'
import EmailVerifyModal from './EmailVerifyModal'
import ToastHost from './ToastHost'
import BackToTop from './BackToTop'
import AppLoader from './AppLoader'
import FilePreviewModal from './FilePreviewModal'
import { useApp } from '../context/useApp'

export default function Layout() {
  const location = useLocation()
  const { ready, pending, t } = useApp()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    const stopNumberWheel = (event) => {
      const el = event.target
      if (!(el instanceof HTMLInputElement) || el.type !== 'number') return
      if (document.activeElement !== el) return
      event.preventDefault()
      el.blur()
    }
    document.addEventListener('wheel', stopNumberWheel, { passive: false, capture: true })
    return () => document.removeEventListener('wheel', stopNumberWheel, { capture: true })
  }, [])

  useEffect(() => {
    document.body.classList.toggle('is-busy', Boolean(pending) || !ready)
    return () => document.body.classList.remove('is-busy')
  }, [pending, ready])

  useEffect(() => {
    const clear = (form) => {
      form?.querySelectorAll('.field-error.is-live').forEach((node) => node.remove())
      form?.querySelectorAll('[aria-invalid="true"]').forEach((node) => node.removeAttribute('aria-invalid'))
    }
    const onInvalid = (event) => {
      const field = event.target
      if (
        !(field instanceof HTMLInputElement)
        && !(field instanceof HTMLTextAreaElement)
        && !(field instanceof HTMLSelectElement)
      ) return
      event.preventDefault()
      const form = field.form
      clear(form)
      field.setAttribute('aria-invalid', 'true')
      const note = document.createElement('p')
      note.className = 'field-error is-live'
      note.textContent = t('form.required')
      const slot = field.closest('.field') || field.parentElement
      slot?.append(note)
    }
    const onInput = (event) => {
      const field = event.target
      if (
        !(field instanceof HTMLInputElement)
        && !(field instanceof HTMLTextAreaElement)
        && !(field instanceof HTMLSelectElement)
      ) return
      field.removeAttribute('aria-invalid')
      field.closest('.field')?.querySelector(':scope > .field-error.is-live')?.remove()
    }
    document.addEventListener('invalid', onInvalid, true)
    document.addEventListener('input', onInput, true)
    return () => {
      document.removeEventListener('invalid', onInvalid, true)
      document.removeEventListener('input', onInput, true)
    }
  }, [t])

  useEffect(() => {
    const bar = document.querySelector('.scroll-progress span')
    if (!bar) return undefined
    let frame = 0

    const updateProgress = () => {
      frame = 0
      const doc = document.documentElement
      const max = doc.scrollHeight - doc.clientHeight
      const progress = max > 0 ? (doc.scrollTop / max) * 100 : 0
      bar.style.transform = `scaleX(${progress / 100})`
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(updateProgress)
    }

    updateProgress()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [location.pathname])

  return (
    <div className="site-shell">
      <div className="scroll-progress" aria-hidden="true">
        <span />
      </div>
      <Navbar />
      <MobileDock />
      <main className="site-main">
        {ready ? (
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        ) : null}
      </main>
      {ready ? <Footer /> : null}
      {!ready ? <AppLoader label={t('ui.loading')} /> : null}
      {ready && pending > 0 ? <AppLoader overlay label={t('ui.working')} /> : null}
      <BackToTop />
      <AuthModal />
      <EmailVerifyModal />
      <ProfileCompleteModal />
      <FilePreviewModal />
      <ToastHost />
    </div>
  )
}
