import { useReveal } from '../hooks/useReveal'

export default function Reveal({
  children,
  className = '',
  delay = 0,
  variant = 'up',
  as: Tag = 'div',
}) {
  const { ref, visible } = useReveal()
  const delayClass = delay ? ` reveal-delay-${delay}` : ''

  return (
    <Tag
      ref={ref}
      className={`reveal reveal-${variant}${visible ? ' is-visible' : ''}${delayClass} ${className}`.trim()}
    >
      {children}
    </Tag>
  )
}
