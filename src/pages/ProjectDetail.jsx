import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import ProjectHandover from '../components/ProjectHandover'
import TelegramPurchaseRequests from '../components/TelegramPurchaseRequests'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import { isPreviewable, projectAttachments, fileChipLabel } from '../lib/projectFiles'
import { styleLabel } from '../lib/styles'
import { withImageWidth } from '../lib/imageVariants'
import SocialRail from '../components/SocialRail'
import PlanCard from '../components/PlanCard'

const galleryImageCache = new Map()

function preloadGalleryImage(src) {
  const cached = galleryImageCache.get(src)
  if (cached) return cached.promise

  const image = new Image()
  const entry = { image, status: 'loading', promise: null }
  entry.promise = new Promise((resolve) => {
    image.onload = async () => {
      try {
        await image.decode()
      } catch {
        // A loaded image is still usable if optional decoding fails.
      }
      entry.status = 'loaded'
      resolve(true)
    }
    image.onerror = () => {
      galleryImageCache.delete(src)
      resolve(false)
    }
  })
  image.decoding = 'async'
  image.fetchPriority = 'high'
  image.src = src
  galleryImageCache.set(src, entry)
  return entry.promise
}

export default function ProjectDetail() {
  const { id } = useParams()
  const {
    projects,
    locale,
    t,
    addToCart,
    toggleSaved,
    savedIds,
    downloadProjectFile,
    downloadProjectBundle,
    bundleProgress,
    upsertProject,
    hasPurchased,
    isOwner,
    ready,
    socialContent,
    toggleProjectLike,
  } = useApp()
  const fromList = projects.find((item) => item.id === id)
  const fromListRef = useRef(fromList)
  fromListRef.current = fromList
  const [fetchedProject, setFetchedProject] = useState(null)
  const project = (fetchedProject?.id === id && fetchedProject) || fromList || null
  const [active, setActive] = useState(0)
  const [imageState, setImageState] = useState({ src: '', status: 'loading', attempt: 0 })
  const [isLiking, setIsLiking] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [dragDirection, setDragDirection] = useState(0)
  const [slideDirection, setSlideDirection] = useState(1)
  const dragRef = useRef(null)
  const suppressClickRef = useRef(false)
  const owned = Boolean(id && hasPurchased(id))
  const purchased = Boolean(project && (owned || isOwner))
  const [requestOpen, setRequestOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const closeHandover = useCallback(() => {
    setSearchParams((params) => {
      const next = new URLSearchParams(params)
      next.delete('handover')
      return next
    }, { replace: true })
  }, [setSearchParams])

  const handleProjectLike = async () => {
    if (!project || isLiking) return
    setIsLiking(true)
    try {
      const result = await toggleProjectLike(project.id)
      if (result?.ok) {
        setFetchedProject((currentProject) => (
          currentProject?.id === project.id
            ? {
                ...currentProject,
                likedByUser: result.liked,
                likesCount: result.likesCount,
              }
            : currentProject
        ))
      }
    } finally {
      setIsLiking(false)
    }
  }

  useEffect(() => {
    if (!id) return undefined
    if (!owned && fromListRef.current) return undefined
    let cancelled = false
    let retries = 0
    const load = () => {
      api.project(id)
        .then((data) => {
          if (cancelled || !data?.project) return
          setFetchedProject(data.project)
          upsertProject(data.project)
        })
        .catch(() => {
          if (cancelled) return
          if (owned && retries < 5) {
            retries += 1
            window.setTimeout(load, 900)
          } else if (!fromListRef.current) {
            setFetchedProject(null)
          }
        })
    }
    load()
    return () => {
      cancelled = true
    }
  }, [id, owned, upsertProject])

  useEffect(() => {
    if (!project?.id || searchParams.get('handover') !== '1' || !purchased) return undefined
    const key = `kp-handover-dl:${project.id}`
    try {
      if (sessionStorage.getItem(key)) return undefined
    } catch {
      /* ignore */
    }
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(key, '1')
      } catch {
        /* ignore */
      }
      document.getElementById('project-downloads')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      downloadProjectBundle(project)
    }, 700)
    return () => window.clearTimeout(timer)
  }, [downloadProjectBundle, project?.id, purchased, searchParams])

  const gallerySources = useMemo(() => {
    if (!project) return []
    const extras = (project.gallery || [])
      .filter((item) => item.showBeforePurchase !== false || purchased || isOwner)
      .map((item) => item.url)
      .filter(Boolean)
    const cover = project.coverImage ? [project.coverImage] : []
    return [...cover, ...extras.filter((url) => url !== project.coverImage)]
  }, [isOwner, project, purchased])
  const gallery = useMemo(
    () => gallerySources.map((url) => withImageWidth(url, 1280)),
    [gallerySources],
  )
  const purchaseImages = useMemo(() => {
    if (!project || (!purchased && !isOwner)) return []
    return [
      ...(project.imageFileId
        ? [{
            id: project.imageFileId,
            kind: 'image',
            name: project.imageName || `${project.name} · cover`,
            mime: project.imageMime || 'image/jpeg',
          }]
        : []),
      ...(project.gallery || []).map((image) => ({
        ...image,
        kind: 'gallery',
      })),
    ]
  }, [isOwner, project, purchased])

  const visibleAttachments = project
    ? projectAttachments(project).filter(
      (file) => purchased || isOwner || (file.showBeforePurchase && isPreviewable(file)),
    )
    : []

  const planCategoryCopy = useMemo(
    () => ({
      interior: t('home.path.interior.title'),
      exterior: t('home.path.exterior.title'),
      technical: t('home.path.technical.title'),
    }),
    [t],
  )

  const moreProjects = useMemo(() => {
    if (!project) return []
    const pool = projects.filter((item) => item.id !== project.id && item.category !== 'technical')
    return pool
      .map((item) => ({
        item,
        score:
          (item.category === project.category ? 2 : 0)
          + (item.style === project.style ? 1 : 0),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
        return Number(b.item.likesCount || 0) - Number(a.item.likesCount || 0)
      })
      .slice(0, 6)
      .map((entry) => entry.item)
  }, [project, projects])

  const description = project?.description?.[locale] || project?.description?.uz || ''
  const current = gallery[active] || withImageWidth(project?.coverImage, 1280) || ''
  const imageStatus = imageState.src === current ? imageState.status : 'loading'
  const imageAttempt = imageState.src === current ? imageState.attempt : 0
  const imageSrc = imageAttempt
    ? `${current}${current.includes('?') ? '&' : '?'}galleryRetry=${imageAttempt}`
    : current
  const retryCurrentImage = () => {
    setImageState((previous) => ({
      src: current,
      status: 'loading',
      attempt: previous.src === current ? previous.attempt + 1 : 1,
    }))
  }

  const goTo = (index, direction) => {
    if (gallery.length < 2) return
    const nextIndex = (index + gallery.length) % gallery.length
    const nextImage = gallery[nextIndex]
    const cached = galleryImageCache.get(nextImage)
    if (cached?.status === 'loaded') {
      setImageState({ src: nextImage, status: 'loaded', attempt: 0 })
    }
    setSlideDirection(direction)
    setActive(nextIndex)
  }

  const handleGalleryPointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea')) {
      return
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset: 0,
      axis: null,
      dragging: false,
      direction: 0,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleGalleryPointerMove = (event) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (!drag.axis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) > 8) {
      drag.axis = Math.abs(deltaX) > Math.abs(deltaY) ? 'horizontal' : 'vertical'
    }
    if (drag.axis !== 'horizontal') return
    event.preventDefault()
    drag.offset = deltaX
    event.currentTarget.style.setProperty('--gallery-drag-offset', `${deltaX}px`)
    const direction = deltaX < 0 ? 1 : -1
    if (direction !== drag.direction) {
      drag.direction = direction
      setDragDirection(direction)
    }
    if (!drag.dragging) {
      drag.dragging = true
      setIsDragging(true)
    }
  }

  const finishGalleryPointer = (event, cancelled = false) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    if (!cancelled && drag.axis === 'horizontal') {
      const threshold = Math.min(90, event.currentTarget.clientWidth * 0.12)
      if (Math.abs(drag.offset) >= threshold) {
        const direction = drag.offset < 0 ? 1 : -1
        goTo(active + direction, direction)
      }
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)
    }
    event.currentTarget.style.removeProperty('--gallery-drag-offset')
    setIsDragging(false)
    setDragDirection(0)
  }

  useEffect(() => {
    if (
      imageState.src !== current
      || imageState.status !== 'error'
      || imageState.attempt >= 2
    ) return undefined
    const retryTimer = window.setTimeout(() => {
      setImageState((previous) => (
        previous.src === current && previous.status === 'error'
          ? { ...previous, status: 'loading', attempt: previous.attempt + 1 }
          : previous
      ))
    }, 700)
    return () => window.clearTimeout(retryTimer)
  }, [current, imageState])

  useEffect(() => {
    if (!current || imageStatus !== 'loading') return undefined
    const timer = window.setTimeout(() => {
      setImageState((previous) => (
        previous.src === current && previous.status === 'loading'
          ? { ...previous, status: 'error' }
          : previous
      ))
    }, 20000)
    return () => window.clearTimeout(timer)
  }, [current, imageStatus])

  useEffect(() => {
    if (imageStatus !== 'loaded' || gallery.length < 2) return undefined
    const ordered = gallery.map((_, offset) => gallery[(active + offset) % gallery.length])
    ordered
      .filter((url, index, urls) => url && url !== current && urls.indexOf(url) === index)
      .forEach((url) => {
        void preloadGalleryImage(url)
      })
    return undefined
  }, [active, current, gallery, imageStatus])

  if (!ready && !project) {
    return (
      <div className="container page-hero">
        <Reveal>
          <p>{t('projects.loading')}</p>
        </Reveal>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('projects.notFound')}</h1>
          <Link to="/projects" className="btn btn-primary">{t('projects.back')}</Link>
        </Reveal>
      </div>
    )
  }

  return (
    <div className="container project-detail">
      <Reveal>
        <Link to="/projects" className="text-arrow-link project-detail-back">
          ← {t('projects.back')}
        </Link>
      </Reveal>

      <div className="project-detail-layout">
        <Reveal>
          <div
            id="project-gallery"
            className={`project-detail-media${isDragging ? ' is-dragging' : ''}`}
            onPointerDownCapture={handleGalleryPointerDown}
            onPointerMove={handleGalleryPointerMove}
            onPointerUp={finishGalleryPointer}
            onPointerCancel={(event) => finishGalleryPointer(event, true)}
            onContextMenu={(event) => {
              if (!purchased && !isOwner) event.preventDefault()
            }}
            onClickCapture={(event) => {
              if (suppressClickRef.current) {
                event.preventDefault()
                event.stopPropagation()
                suppressClickRef.current = false
              }
            }}
            aria-roledescription="carousel"
          >
            <div className="project-detail-stage">
            {current ? (
              <>
                {isDragging && dragDirection ? (
                  <img
                    className="project-detail-drag-preview"
                    style={{ left: dragDirection > 0 ? '100%' : '-100%' }}
                    src={gallery[(active + dragDirection + gallery.length) % gallery.length]}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    draggable="false"
                  />
                ) : null}
                <img
                  key={imageSrc}
                  className={[
                    imageStatus === 'loaded' ? 'is-loaded' : 'is-loading',
                    imageStatus === 'loaded'
                      ? slideDirection > 0 ? 'is-entering-next' : 'is-entering-previous'
                      : '',
                  ].filter(Boolean).join(' ')}
                  src={imageSrc}
                  alt={project.name}
                  decoding="async"
                  fetchPriority="high"
                  draggable="false"
                  onLoad={() => {
                    const cached = galleryImageCache.get(current)
                    if (cached) cached.status = 'loaded'
                    setImageState({ src: current, status: 'loaded', attempt: imageAttempt })
                  }}
                  onError={() => {
                    galleryImageCache.delete(current)
                    setImageState({ src: current, status: 'error', attempt: imageAttempt })
                  }}
                />
                {imageStatus !== 'loaded' ? (
                  <div
                    className={`project-detail-image-status${imageStatus === 'error' ? ' is-error' : ''}`}
                    role={imageStatus === 'error' ? 'alert' : 'status'}
                    aria-live="polite"
                  >
                    {imageStatus === 'error' ? (
                      <button type="button" className="btn btn-secondary" onClick={retryCurrentImage}>
                        {t('projects.imageLoadFailed')}
                      </button>
                    ) : (
                      <>
                        <span className="project-detail-image-spinner" aria-hidden="true" />
                        <span>{t('projects.imageLoading')}</span>
                      </>
                    )}
                  </div>
                ) : null}
              </>
            ) : (
              <ProjectVisual tone={project.tone} />
            )}
            {gallery.length > 1 ? (
              <div className="project-detail-gallery-nav">
                <button type="button" onClick={() => goTo(active - 1, -1)} aria-label="Previous image">‹</button>
                <span aria-live="polite">{active + 1} / {gallery.length}</span>
                <button type="button" onClick={() => goTo(active + 1, 1)} aria-label="Next image">›</button>
              </div>
            ) : null}
            </div>
            {gallery.length > 1 ? (
              <div className="project-detail-thumbs">
                {gallerySources.map((src, index) => (
                  <button
                    key={`image-${index}`}
                    type="button"
                    className={index === active ? 'is-active' : ''}
                    onClick={() => goTo(index, index >= active ? 1 : -1)}
                    aria-label={`${t('projects.gallery')} ${index + 1}`}
                    aria-current={index === active ? 'true' : undefined}
                  >
                    <img
                      src={withImageWidth(src, 640)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable="false"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </Reveal>

        <Reveal className="project-detail-info-column">
          <div className="project-detail-copy">
            <span className="section-kicker">
              {styleLabel(project.style) || project.category}
            </span>
            <h1>{project.name}</h1>
            <button
              type="button"
              className={`project-like-button project-like-button-large${project.likedByUser ? ' is-liked' : ''}`}
              onClick={handleProjectLike}
              aria-pressed={Boolean(project.likedByUser)}
              aria-label={project.likedByUser ? t('social.unlike') : t('social.like')}
              aria-busy={isLiking}
              disabled={isLiking}
            >
              <span aria-hidden="true">{project.likedByUser ? '♥' : '♡'}</span>
              <span>{Number(project.likesCount || 50).toLocaleString()}</span>
            </button>
            {project.projectCode ? (
              <p className="project-public-code">{t('cart.projectId')} #{project.projectCode}</p>
            ) : null}
            <strong className="project-detail-price">
              ${Number(project.price || 0).toLocaleString()}
            </strong>
            {!purchased && !isOwner ? (
              <TelegramPurchaseRequests projectId={project.id} onOpenChange={setRequestOpen} />
            ) : null}
            <p>{description}</p>
          </div>
        </Reveal>

        <Reveal className="project-detail-extras-column">
          <div className="project-detail-extras">
            <div className="plan-specs">
              {project.areaSqm ? (
                <span>
                  <em>{project.areaSqm}</em>
                  {' '}
                  m²
                </span>
              ) : null}
              {project.bedrooms != null ? (
                <span>
                  <em>{project.bedrooms}</em>
                  {' '}
                  {t('plan.beds')}
                </span>
              ) : null}
              {project.bathrooms != null ? (
                <span>
                  <em>{project.bathrooms}</em>
                  {' '}
                  {t('plan.baths')}
                </span>
              ) : null}
              {project.stories != null ? (
                <span>
                  <em>{project.stories}</em>
                  {' '}
                  {t('plan.stories')}
                </span>
              ) : null}
              {project.garageCars != null ? (
                <span>
                  <em>{project.garageCars}</em>
                  {' '}
                  {t('plan.cars')}
                </span>
              ) : null}
              {project.widthM ? (
                <span>
                  <em>{project.widthM}</em>
                  {' '}
                  {t('owner.widthM')}
                </span>
              ) : null}
              {project.depthM ? (
                <span>
                  <em>{project.depthM}</em>
                  {' '}
                  {t('owner.depthM')}
                </span>
              ) : null}
            </div>

            {project.floorDetails?.length ? (
              <section className="project-floor-summary" aria-label={t('owner.floorDetails')}>
                <h2>{t('owner.floorDetails')}</h2>
                {project.floorDetails.map((floor, floorIndex) => {
                  const defaultRooms = [
                    ['bedrooms', t('owner.bedrooms')],
                    ['kidsBedroom', t('owner.kidsBedroom')],
                    ['kitchen', t('owner.kitchen')],
                    ['livingRoom', t('owner.livingRoom')],
                    ['bathroom', t('owner.bathrooms')],
                    ['hall', t('owner.hall')],
                  ]
                  const rooms = defaultRooms
                    .map(([key, label]) => ({ label, value: Number(floor.rooms?.[key] || 0) }))
                    .filter((room) => room.value > 0)
                    .concat(
                      (floor.customRooms || [])
                        .map((room) => ({ label: room.title, value: Number(room.value || 0) }))
                        .filter((room) => room.label && room.value > 0),
                    )
                  if (!rooms.length) return null
                  return (
                    <div className="project-floor-summary-card" key={`floor-${floorIndex + 1}`}>
                      <strong>{floorIndex + 1}-{t('owner.floor')}</strong>
                      <ul>
                        {rooms.map((room) => (
                          <li key={room.label}>
                            <span>{room.label}</span>
                            <b>{room.value}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </section>
            ) : null}
          </div>
        </Reveal>

        <Reveal className="project-detail-actions-column">
          <div className="project-detail-actions">
            {purchased ? (
              <ProjectHandover
                project={project}
                imagesCount={purchaseImages.length}
                filesCount={projectAttachments(project).length}
                showModal={searchParams.get('handover') === '1'}
                onCloseModal={closeHandover}
                onDownload={() => downloadProjectBundle(project)}
              />
            ) : null}
            {visibleAttachments.length + purchaseImages.length ? (
            <section id="project-downloads" className="purchase-downloads">
              <h2>
                {purchased
                  ? t('projects.purchaseFilesTitle')
                  : `${visibleAttachments.length + purchaseImages.length} ${t('projects.purchaseFiles')}`}
              </h2>
              {purchased ? (
                <button
                  type="button"
                  className="btn btn-primary btn-block project-download-all"
                  disabled={bundleProgress?.id === project.id}
                  onClick={() => downloadProjectBundle(project)}
                >
                  {bundleProgress?.id === project.id
                    ? `${bundleProgress.percent}%`
                    : t('projects.downloadAll')}
                </button>
              ) : null}
              <div className="purchase-download-grid">
                {visibleAttachments.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    className="purchase-download-card"
                    onClick={() => downloadProjectFile(project, file)}
                  >
                    <span className="purchase-download-icon" aria-hidden="true">
                      {file.mime?.toLowerCase().includes('pdf')
                        ? 'PDF'
                        : String(file.kind || 'file').toUpperCase()}
                    </span>
                    <span className="purchase-download-name">{fileChipLabel(file)}</span>
                    <span className="purchase-download-action">{t('projects.openDownload')} ↓</span>
                  </button>
                ))}
                {purchaseImages.map((file, index) => (
                  <button
                    key={file.id}
                    type="button"
                    className="purchase-download-card"
                    onClick={() => downloadProjectFile(project, file)}
                  >
                    <span className="purchase-download-icon purchase-image-icon" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="purchase-download-name">
                      {file.name || `${t('projects.gallery')} ${index + 1}`}
                    </span>
                    <span className="purchase-download-action">{t('projects.openDownload')} ↓</span>
                  </button>
                ))}
              </div>
            </section>
            ) : null}

            <div className="inline-actions">
              {isOwner ? (
                <Link to="/owner?tab=projects" className="btn btn-dark">
                  {t('owner.tabProjects')}
                </Link>
              ) : purchased ? null : requestOpen ? (
                <Link to="/messages" className="btn btn-dark">
                  {t('tgreq.openChat')}
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-dark"
                    onClick={() =>
                      addToCart({
                        id: project.id,
                        name: project.name,
                        price: project.price || 1800,
                        quantity: 1,
                        tone: project.tone,
                        coverImage: project.coverImage || '',
                      })
                    }
                  >
                    {t('projects.buy')}
                  </button>
                  <Link to="/cart" className="btn btn-secondary">
                    {t('toast.viewCart')}
                  </Link>
                </>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => toggleSaved(project.id)}>
                {savedIds.includes(project.id) ? t('projects.saved') : t('projects.save')}
              </button>
            </div>
            <SocialRail
              content={socialContent.projects?.[project.id]}
              scope="project"
              projectId={project.id}
              title={project.name}
            />
          </div>
        </Reveal>
      </div>

      {moreProjects.length ? (
        <Reveal className="project-detail-more">
          <div className="project-detail-more-head">
            <h2>{t('projects.moreTitle')}</h2>
            <Link to="/projects" className="text-arrow-link">
              {t('projects.moreAll')}
            </Link>
          </div>
          <div className="plan-grid">
            {moreProjects.map((item) => (
              <PlanCard
                key={item.id}
                project={item}
                locale={locale}
                t={t}
                copy={planCategoryCopy}
                saved={savedIds.includes(item.id)}
                purchased={hasPurchased(item.id)}
                isOwner={isOwner}
                onAddCart={() =>
                  addToCart({
                    id: item.id,
                    name: item.name,
                    price: item.price || 1800,
                    quantity: 1,
                    tone: item.tone,
                    coverImage: item.coverImage || '',
                  })
                }
                onToggleSave={() => toggleSaved(item.id)}
                onDownloadFile={(file) => downloadProjectFile(item, file)}
              />
            ))}
          </div>
        </Reveal>
      ) : null}
    </div>
  )
}
