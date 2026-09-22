export default function ProjectVisual({ tone = 'teal', className = '' }) {
  return (
    <div className={`showcase-canvas tone-${tone} ${className}`.trim()}>
      <div className="showcase-grid-lines" />
      <div className="showcase-shape showcase-shape-a" />
      <div className="showcase-shape showcase-shape-b" />
    </div>
  )
}
