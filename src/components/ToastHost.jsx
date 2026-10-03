import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'

export default function ToastHost() {
  const { toast } = useApp()

  if (!toast) return null

  return (
    <div className={`toast-host ${toast.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
      <span>{toast.message}</span>
      {toast.href && toast.actionLabel ? (
        <Link to={toast.href} className="toast-action">
          {toast.actionLabel}
        </Link>
      ) : null}
    </div>
  )
}
