import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'

export default function SoonMedia({ to = '/projects', label }) {
  const { t } = useApp()
  const text = t('home.slideSoon')

  return (
    <Link to={to} className="about-media about-media-soon" aria-label={label || text}>
      <img src="/kamol-project-mark-light.png" alt="" aria-hidden="true" />
      <span>{text}</span>
    </Link>
  )
}
