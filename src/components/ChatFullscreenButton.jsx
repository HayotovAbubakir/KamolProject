export default function ChatFullscreenButton({ isFullscreen, onClick, t }) {
  return (
    <button
      type="button"
      className="chat-fullscreen-toggle"
      onClick={onClick}
      aria-label={isFullscreen ? t('chat.exitFullscreen') : t('chat.fullscreen')}
      title={isFullscreen ? t('chat.exitFullscreen') : t('chat.fullscreen')}
    >
      {isFullscreen ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4m11 5v-5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  )
}
