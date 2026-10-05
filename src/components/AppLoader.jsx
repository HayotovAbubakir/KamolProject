export default function AppLoader({ overlay = false, label }) {
  return (
    <div
      className={`app-loader ${overlay ? 'is-overlay' : ''}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="app-loader-stage" aria-hidden="true">
        <span className="app-loader-grid" />
        <span className="app-loader-glow" />
      </div>

      <div className="app-loader-body">
        <svg className="app-loader-plan" viewBox="0 0 160 108" fill="none">
          <rect className="plan-frame" x="10" y="10" width="140" height="88" rx="2" />
          <path className="plan-wall" d="M10 52h140M78 10v88" />
          <path className="plan-room" d="M10 10h68v42H10z" />
          <path className="plan-room delay" d="M78 10h72v42H78z" />
          <path className="plan-room delay-2" d="M10 52h68v46H10z" />
          <rect className="plan-core" x="96" y="62" width="36" height="24" />
          <path className="plan-door" d="M42 52v-10M78 31h10M114 86v10" />
        </svg>

        <img className="app-loader-mark" src="/kamol-project-logo.png" alt="" />
        <p className="app-loader-brand">
          Kamol
          <small>Project</small>
        </p>
        <div className="app-loader-bar">
          <i />
        </div>
      </div>
    </div>
  )
}
