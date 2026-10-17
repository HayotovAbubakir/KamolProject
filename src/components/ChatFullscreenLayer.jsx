import { createPortal } from 'react-dom'

export default function ChatFullscreenLayer({ active, className, children }) {
  const content = <div className={`${className}${active ? ' is-fullscreen' : ''}`}>{children}</div>
  return active ? createPortal(content, document.body) : content
}
