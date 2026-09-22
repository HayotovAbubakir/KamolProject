import { useApp } from '../context/useApp'

export default function ToastHost() {
  const { toast } = useApp()

  if (!toast) return null

  return (
    <div className={`toast-host ${toast.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
      {toast.message}
    </div>
  )
}
