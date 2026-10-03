import Spinner from './Spinner'

export default function AppLoader({ overlay = false, label }) {
  return (
    <div
      className={`app-loader ${overlay ? 'is-overlay' : ''}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="app-loader-card">
        <Spinner />
        <p>{label}</p>
      </div>
    </div>
  )
}
