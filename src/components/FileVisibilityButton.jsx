export default function FileVisibilityButton({ visible, onClick, t, disabled = false }) {
  const label = t(visible ? 'owner.visibleBeforePurchase' : 'owner.hiddenBeforePurchase')
  return (
    <button
      type="button"
      className={`file-visibility-toggle${visible ? ' is-visible' : ''}`}
      aria-label={label}
      aria-pressed={visible}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {visible ? (
          <>
            <path
              d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"
              stroke="currentColor"
              strokeWidth="1.7"
            />
            <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" />
          </>
        ) : (
          <>
            <path
              d="M3 3l18 18M10.6 6.2A10.8 10.8 0 0 1 12 6c6.3 0 9.5 6 9.5 6a14.7 14.7 0 0 1-3.1 3.6M6.2 6.7C3.8 8.2 2.5 12 2.5 12s3.2 6 9.5 6c.8 0 1.6-.1 2.3-.3"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    </button>
  )
}
