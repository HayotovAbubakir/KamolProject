import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../context/useApp'
import { imageSrcSet, withImageWidth } from '../lib/imageVariants'
import { uploadProjectFile } from '../lib/upload'

function SocialViewer({
  items,
  startAt,
  onClose,
  opener,
  getInteractions,
  toggleLike,
  sendChat,
  isAuthenticated,
  openAuth,
  isOwner,
  replyDraft,
  setReplyDraft,
  t,
}) {
  const [index, setIndex] = useState(startAt)
  const [interactionState, setInteractionState] = useState(null)
  const [ownLikeState, setOwnLikeState] = useState(null)
  const [showLikersFor, setShowLikersFor] = useState('')
  const [replyBusy, setReplyBusy] = useState(false)
  const [status, setStatus] = useState(() => t('social.storyPosition')
    .replace('{current}', String(startAt + 1))
    .replace('{total}', String(items.length)))
  const viewerId = useId()
  const dialogRef = useRef(null)
  const scrollRegionRef = useRef(null)
  const current = items[index]
  const interactions = interactionState?.mediaId === current?.id ? interactionState.data : null
  const ownLiked = ownLikeState?.mediaId === current?.id && ownLikeState.liked
  const liked = isOwner ? Boolean(interactions?.likedByUser) : ownLiked
  const showLikers = showLikersFor === current?.id
  const replyText = replyDraft.mediaId === current?.id ? replyDraft.text : ''
  const move = useCallback((step) => {
    const nextIndex = (index + step + items.length) % items.length
    setIndex(nextIndex)
    setStatus(
      t('social.storyPosition')
        .replace('{current}', String(nextIndex + 1))
        .replace('{total}', String(items.length)),
    )
  }, [index, items.length, t])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined

    const scrollX = window.scrollX
    const scrollY = window.scrollY
    const shouldLockBody = !document.body.classList.contains('modal-open')
    const savedStyles = ['position', 'top', 'left', 'right', 'width', 'overflow', 'overscroll-behavior']
      .reduce((styles, property) => {
        styles[property] = document.body.style.getPropertyValue(property)
        styles[`${property}Priority`] = document.body.style.getPropertyPriority(property)
        return styles
      }, {})

    if (shouldLockBody) {
      document.body.style.position = 'fixed'
      document.body.style.top = `${-scrollY}px`
      document.body.style.left = `${-scrollX}px`
      document.body.style.right = '0'
      document.body.style.width = '100%'
      document.body.style.overflow = 'hidden'
      document.body.style.overscrollBehavior = 'none'
    }

    if (!dialog.open) dialog.showModal()
    scrollRegionRef.current?.focus({ preventScroll: true })

    return () => {
      if (dialog.open) dialog.close()
      if (shouldLockBody) {
        Object.entries(savedStyles).forEach(([property, value]) => {
          if (property.endsWith('Priority')) return
          const priority = savedStyles[`${property}Priority`]
          if (value) document.body.style.setProperty(property, value, priority)
          else document.body.style.removeProperty(property)
        })
        if (opener?.isConnected) opener.focus({ preventScroll: true })
        window.scrollTo(scrollX, scrollY)
      } else if (opener?.isConnected) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [opener])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      const target = event.target
      const editable = target instanceof Element && target.closest(
        'input, textarea, select, [contenteditable="true"], [role="textbox"]',
      )
      const mediaControls = target instanceof HTMLVideoElement && target.controls
      if (editable || mediaControls || !dialogRef.current?.contains(document.activeElement)) return
      event.preventDefault()
      move(event.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [move])

  useEffect(() => {
    if (!isOwner || !current?.id) return undefined
    let active = true
    getInteractions(current.id).then((result) => {
      if (active) setInteractionState({ mediaId: current.id, data: result })
    })
    return () => {
      active = false
    }
  }, [current?.id, getInteractions, isOwner])

  const handleLike = async () => {
    const result = await toggleLike(current.id)
    if (!result.ok) return
    if (isOwner) setInteractionState({ mediaId: current.id, data: result.interactions })
    else setOwnLikeState({ mediaId: current.id, liked: Boolean(result.liked) })
  }

  const handleReply = async (event) => {
    event.preventDefault()
    const text = replyText.trim()
    if (!text || replyBusy) return
    if (!isAuthenticated) {
      setStatus(t('social.replyLoginRequired'))
      onClose()
      window.setTimeout(() => openAuth('login'), 0)
      return
    }
    setReplyBusy(true)
    setStatus(t('social.replySending'))
    try {
      const result = await sendChat(text)
      if (result?.ok) {
        setReplyDraft({ mediaId: current.id, text: '' })
        setStatus(t('social.replySent'))
      } else {
        setStatus(t('social.replyFailed'))
      }
    } catch {
      setStatus(t('social.replyFailed'))
    } finally {
      setReplyBusy(false)
    }
  }

  if (!current) return null
  return (
    <dialog
      ref={dialogRef}
      className="social-viewer"
      aria-labelledby={`${viewerId}-title`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <h2 id={`${viewerId}-title`} className="sr-only">{t('social.viewerTitle')}</h2>
      <button className="social-viewer-close" type="button" onClick={onClose} aria-label={t('auth.close')}>×</button>
      {items.length > 1 ? (
        <>
          <button type="button" className="social-viewer-nav is-prev" onClick={() => move(-1)} aria-label={t('social.previousStory')}>‹</button>
          <button type="button" className="social-viewer-nav is-next" onClick={() => move(1)} aria-label={t('social.nextStory')}>›</button>
        </>
      ) : null}
      <div
        ref={scrollRegionRef}
        className="social-viewer-content"
        tabIndex={0}
        role="region"
        aria-label={t('social.viewerContent')}
      >
        <div className="social-viewer-media">
          {current.mime?.startsWith('video/') ? (
            <video key={current.id} src={current.url} controls autoPlay playsInline />
          ) : (
            <img
              src={withImageWidth(current.url, 1280)}
              srcSet={imageSrcSet(current.url)}
              sizes="100vw"
              alt={current.caption || ''}
              decoding="async"
            />
          )}
          <div className="social-viewer-progress" aria-hidden="true">
            {items.map((item, itemIndex) => <i key={item.id} className={itemIndex === index ? 'is-active' : ''} />)}
          </div>
        </div>
        {current.caption ? <p className="social-viewer-caption">{current.caption}</p> : null}
        <div className="social-viewer-interactions">
          <div className="social-viewer-actions">
            <button
              type="button"
              className={`social-viewer-like${liked ? ' is-liked' : ''}`}
              onClick={handleLike}
              aria-pressed={liked}
            >
              <span aria-hidden="true">{liked ? '♥' : '♡'}</span>
              {isOwner ? interactions?.likesCount ?? current.likesCount ?? 0 : null}
            </button>
            {isOwner ? (
              <>
              <button
                type="button"
                className="social-viewer-likers-toggle"
                onClick={() => setShowLikersFor((value) => (value === current.id ? '' : current.id))}
              >
                {showLikers ? t('social.hideLikers') : t('social.showLikers')}
              </button>
              </>
            ) : null}
          </div>
          {isOwner && showLikers ? (
              <div className="social-viewer-likers">
                {interactions?.likers?.length ? interactions.likers.map((liker) => (
                  <span key={liker.id} title={liker.publicId || liker.name}>
                    {liker.picture ? <img src={liker.picture} alt="" /> : null}
                    {liker.name}
                  </span>
                )) : <span>{t('social.noLikers')}</span>}
                {interactions?.likersTruncated ? <span>{t('social.moreLikers')}</span> : null}
              </div>
          ) : null}
          {!isOwner ? (
            <form className="social-viewer-reply-form" onSubmit={handleReply}>
              <label htmlFor={`${viewerId}-reply`}>{t('social.privateReplyLabel')}</label>
              <p id={`${viewerId}-reply-hint`} className="social-viewer-reply-hint">
                {t('social.privateReplyHint')}
              </p>
              <div className="social-viewer-reply-controls">
                <input
                  id={`${viewerId}-reply`}
                  value={replyText}
                  onChange={(event) => setReplyDraft({ mediaId: current.id, text: event.target.value })}
                  required
                  maxLength={500}
                  placeholder={t('social.privateReplyPlaceholder')}
                  aria-describedby={`${viewerId}-reply-hint`}
                  disabled={replyBusy}
                />
                <button type="submit" disabled={replyBusy}>
                  {replyBusy ? t('social.replySending') : t('social.sendReply')}
                </button>
              </div>
            </form>
          ) : null}
          <div className="social-viewer-status" role="status" aria-live="polite" aria-atomic="true">
            {status}
          </div>
        </div>
      </div>
    </dialog>
  )
}

export default function SocialRail({ content, scope, projectId = '', title }) {
  const {
    isOwner,
    refreshSocialContent,
    deleteSocialMedia,
    getSocialInteractions,
    toggleSocialLike,
    sendChat,
    isAuthenticated,
    openAuth,
    showToast,
    t,
  } = useApp()
  const [addOpen, setAddOpen] = useState(false)
  const [mode, setMode] = useState('')
  const [highlightTitle, setHighlightTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [showOnHome, setShowOnHome] = useState(false)
  const [selectedFiles, setSelectedFiles] = useState([])
  const [selectedCover, setSelectedCover] = useState(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [viewer, setViewer] = useState(null)
  const [replyDraft, setReplyDraft] = useState({ mediaId: '', text: '' })
  const [imageSlideIndex, setImageSlideIndex] = useState(0)
  const [imageDragOffset, setImageDragOffset] = useState(0)
  const [isDraggingImages, setIsDraggingImages] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const fileInput = useRef(null)
  const imageDragStart = useRef(0)
  const didDragImages = useRef(false)
  const coverImages = useMemo(
    () => selectedFiles
      .filter((file) => file.type.startsWith('image/'))
      .map((file) => ({ file, url: URL.createObjectURL(file) })),
    [selectedFiles],
  )
  const activeCover = coverImages.find(({ file }) => file === selectedCover) || coverImages[0] || null

  useEffect(
    () => () => coverImages.forEach(({ url }) => URL.revokeObjectURL(url)),
    [coverImages],
  )

  const groups = useMemo(() => {
    const result = []
    const stories = (content?.stories || []).filter((item) => item.mime?.startsWith('video/'))
    if (stories.length) result.push({ id: 'stories', title: t('social.stories'), items: stories })
    for (const highlight of content?.highlights || []) {
      const items = (highlight.items || []).filter((item) => item.mime?.startsWith('video/'))
      if (items.length) {
        result.push({
          id: highlight.id,
          title: highlight.title,
          items,
          coverUrl: highlight.coverUrl,
        })
      }
    }
    return result
  }, [content, t])
  const imageSlides = useMemo(() => {
    const items = [
      ...(content?.stories || []),
      ...(content?.highlights || []).flatMap((highlight) => highlight.items || []),
    ].filter((item) => item.mime?.startsWith('image/'))
    return [...new Map(items.map((item) => [item.id, item])).values()].sort(
      (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0),
    )
  }, [content])
  const selectedImageIndex = Math.min(imageSlideIndex, imageSlides.length - 1)
  const currentImage = imageSlides[selectedImageIndex]

  useEffect(() => {
    if (isDraggingImages || imageSlides.length < 2) return undefined
    const timer = window.setTimeout(
      () => setImageSlideIndex((index) => (Math.min(index, imageSlides.length - 1) + 1) % imageSlides.length),
      4000,
    )
    return () => window.clearTimeout(timer)
  }, [imageSlideIndex, imageSlides.length, isDraggingImages])

  const handleImagePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return
    if (event.target.closest('.project-slider-controls, .social-news-delete, .social-news-interactions')) return
    imageDragStart.current = event.clientX
    didDragImages.current = false
    setImageDragOffset(0)
    setIsDraggingImages(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleImagePointerMove = (event) => {
    if (!isDraggingImages) return
    const rawDistance = event.clientX - imageDragStart.current
    const atStart = selectedImageIndex === 0 && rawDistance > 0
    const atEnd = selectedImageIndex === imageSlides.length - 1 && rawDistance < 0
    const distance = atStart || atEnd ? rawDistance * 0.18 : rawDistance
    if (Math.abs(distance) > 5) didDragImages.current = true
    setImageDragOffset(distance)
  }

  const finishImageDrag = (event) => {
    if (!isDraggingImages) return
    const threshold = Math.min(90, event.currentTarget.clientWidth * 0.12)
    if (imageDragOffset < -threshold && selectedImageIndex < imageSlides.length - 1) {
      setImageSlideIndex(selectedImageIndex + 1)
    } else if (imageDragOffset > threshold && selectedImageIndex > 0) {
      setImageSlideIndex(selectedImageIndex - 1)
    }
    setImageDragOffset(0)
    setIsDraggingImages(false)
    window.setTimeout(() => {
      didDragImages.current = false
    }, 0)
  }

  const closeAdd = useCallback((force = false) => {
    if (busy && !force) return
    setAddOpen(false)
    setMode('')
    setHighlightTitle('')
    setCaption('')
    setShowOnHome(false)
    setSelectedFiles([])
    setSelectedCover(null)
  }, [busy])

  useEffect(() => {
    if (!addOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) closeAdd()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [addOpen, busy, closeAdd])

  const chooseFiles = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return
    setSelectedFiles((current) => [...current, ...files])
  }

  const upload = async () => {
    if (!mode || !selectedFiles.length || (mode === 'highlight' && !highlightTitle.trim())) return
    const filesToUpload = [...selectedFiles]
    setBusy(true)
    setProgress(0)
    try {
      for (let index = 0; index < filesToUpload.length; index += 1) {
        await uploadProjectFile({
          projectId,
          kind: 'story',
          file: filesToUpload[index],
          social: {
            scope,
            projectId,
            type: mode,
            title: mode === 'highlight' ? highlightTitle.trim() : '',
            caption: caption.trim(),
            showOnHome: scope === 'project' && showOnHome,
            isCover: mode === 'highlight' && filesToUpload[index] === activeCover?.file,
          },
          onProgress: (partProgress) =>
            setProgress(Math.round(((index + partProgress) / filesToUpload.length) * 100)),
        })
        setSelectedFiles((current) => current.filter((file) => file !== filesToUpload[index]))
      }
      await refreshSocialContent()
      showToast(t('social.uploaded'))
      closeAdd(true)
    } catch (error) {
      showToast(t(error.code === 'story_media_type' ? 'social.mediaTypeError' : 'social.uploadFailed'), 'error')
    } finally {
      setBusy(false)
      setProgress(0)
    }
  }

  const remove = async () => {
    if (!deleteTarget || deleteBusy) return
    setDeleteBusy(true)
    try {
      const result = await deleteSocialMedia(deleteTarget.id)
      if (result.ok) {
        showToast(t('social.deleted'))
        setDeleteTarget(null)
      } else {
        showToast(t('social.deleteFailed'), 'error')
      }
    } finally {
      setDeleteBusy(false)
    }
  }

  if (!groups.length && !imageSlides.length && !isOwner) return null
  return (
    <section className="social-rail" aria-label={title || t('social.title')}>
      <div className="social-rail-heading">
        <div><span className="section-kicker">{t('social.kicker')}</span><h2>{title || t('social.title')}</h2></div>
        {isOwner ? (
          <button
            type="button"
            className="social-rail-add-button"
            onClick={() => setAddOpen(true)}
            aria-label={t('social.add')}
            title={t('social.add')}
          >
            +
          </button>
        ) : null}
      </div>
      <div className="social-rail-items">
        {groups.map((group) => (
          <div className="social-rail-item" key={group.id}>
            <button type="button" className="social-rail-circle" onClick={(event) => setViewer({ items: group.items, startAt: 0, opener: event.currentTarget })}>
              {group.coverUrl || !group.items[0].mime?.startsWith('video/') ? (
                <img
                  src={withImageWidth(group.coverUrl || group.items[0].url, 640)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <video
                  src={group.items[0].url}
                  muted
                  autoPlay
                  loop
                  playsInline
                  preload="metadata"
                  aria-hidden="true"
                />
              )}
            </button>
            <span>{group.title}</span>
            {isOwner ? (
              <div className="social-rail-manage">
                {group.items.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setDeleteTarget(item)}
                    aria-label={t('social.delete')}
                  >
                    ×
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      {currentImage ? (
        <div
          className={`project-slider social-news-slider${isDraggingImages ? ' is-dragging' : ''}`}
          aria-label={t('social.title')}
          onPointerDown={handleImagePointerDown}
          onPointerMove={handleImagePointerMove}
          onPointerUp={finishImageDrag}
          onPointerCancel={finishImageDrag}
          onClickCapture={(event) => {
            if (didDragImages.current) {
              event.preventDefault()
              event.stopPropagation()
            }
          }}
        >
          <div
            className="project-slider-track"
            style={{
              transform: `translateX(calc(-${selectedImageIndex * 100}% + ${imageDragOffset}px))`,
            }}
          >
            {imageSlides.map((item, index) => (
              <article
                key={item.id}
                className={`project-slide${index === selectedImageIndex ? ' is-active' : ''}`}
                aria-hidden={index !== selectedImageIndex}
              >
                <div className="project-slide-media">
                  <button
                    type="button"
                    className="social-news-open"
                    onClick={(event) => setViewer({ items: imageSlides, startAt: index, opener: event.currentTarget })}
                    aria-label={item.caption || item.title || t('social.title')}
                    tabIndex={index === selectedImageIndex ? 0 : -1}
                  >
                    <img
                      src={withImageWidth(item.url, 1280)}
                      srcSet={imageSrcSet(item.url)}
                      sizes="(max-width: 760px) calc(100vw - 2rem), 60vw"
                      alt={item.caption || item.title || t('social.title')}
                      loading={index === imageSlideIndex ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={index === imageSlideIndex ? 'high' : 'auto'}
                    />
                  </button>
                  <div className="project-slide-grid" />
                  <span className="project-slide-number">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {isOwner ? (
                    <button
                      type="button"
                      className="social-news-delete"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={t('social.delete')}
                      tabIndex={index === selectedImageIndex ? 0 : -1}
                    >
                      ×
                    </button>
                  ) : null}
                </div>
                <div className="project-slide-copy">
                  <span>{item.title || t('social.kicker')}</span>
                  <h3>{item.caption || item.title || t('social.title')}</h3>
                  <button
                    type="button"
                    className="text-arrow-link social-news-interactions"
                    onClick={(event) => setViewer({ items: imageSlides, startAt: index, opener: event.currentTarget })}
                    tabIndex={index === selectedImageIndex ? 0 : -1}
                  >
                    {t('social.openInteractions')} <span>↗</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="project-slider-controls">
            <div className="project-slider-dots" role="tablist" aria-label="News images">
              {imageSlides.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={index === selectedImageIndex ? 'is-active' : ''}
                  onClick={() => setImageSlideIndex(index)}
                  aria-label={`${index + 1}: ${item.caption || item.title || t('social.title')}`}
                  aria-current={index === selectedImageIndex ? 'true' : undefined}
                >
                  <span />
                </button>
              ))}
            </div>
            <div className="project-slider-arrows">
              <button
                type="button"
                onClick={() => setImageSlideIndex((selectedImageIndex - 1 + imageSlides.length) % imageSlides.length)}
                aria-label="Previous image"
              >
                ←
              </button>
              <span>
                {String(selectedImageIndex + 1).padStart(2, '0')} / {String(imageSlides.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setImageSlideIndex((selectedImageIndex + 1) % imageSlides.length)}
                aria-label="Next image"
              >
                →
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {isOwner && addOpen ? (
        <div className="social-add-backdrop" onClick={closeAdd}>
          <section
            className="social-add-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="social-add-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="social-add-header">
              <h3 id="social-add-title">{t('social.addTitle')}</h3>
              <button type="button" onClick={closeAdd} disabled={busy} aria-label={t('auth.close')}>×</button>
            </header>
            <p className="social-add-label">{t('social.chooseType')}</p>
            <div className="social-add-types">
              <button type="button" className={mode === 'story' ? 'is-selected' : ''} onClick={() => setMode('story')}>
                {t('social.story')}
              </button>
              <button type="button" className={mode === 'highlight' ? 'is-selected' : ''} onClick={() => setMode('highlight')}>
                {t('social.highlight')}
              </button>
            </div>
            {mode === 'highlight' ? (
              <label className="social-add-field">
                <span>{t('social.highlightTitle')}</span>
                <input
                  value={highlightTitle}
                  onChange={(event) => setHighlightTitle(event.target.value)}
                  maxLength={60}
                  placeholder={t('social.highlightTitle')}
                  disabled={busy}
                />
              </label>
            ) : null}
            {mode ? (
              <>
                <input
                  ref={fileInput}
                  className="social-add-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime"
                  multiple
                  disabled={busy}
                  onChange={chooseFiles}
                />
                <button
                  type="button"
                  className="social-add-choose"
                  onClick={() => fileInput.current?.click()}
                  disabled={busy}
                >
                  {t('social.chooseFiles')}
                </button>
              </>
            ) : null}
            {selectedFiles.length ? (
              <div className="social-add-selected">
                <strong>{selectedFiles.length} {t('social.selected')}</strong>
                <ul>
                  {selectedFiles.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`}>
                      <span>{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedFiles((current) => current.filter((_, i) => i !== index))}
                        disabled={busy}
                        aria-label={`${t('social.remove')} ${file.name}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {mode === 'highlight' ? (
              <div className="social-cover-picker">
                <strong>{t('social.coverImage')}</strong>
                {coverImages.length ? (
                  <div className="social-cover-options">
                    {coverImages.map(({ file, url }) => (
                      <button
                        type="button"
                        key={`${file.name}-${file.lastModified}`}
                        className={activeCover?.file === file ? 'is-selected' : ''}
                        onClick={() => setSelectedCover(file)}
                        aria-label={`${t('social.useAsCover')}: ${file.name}`}
                        title={file.name}
                      >
                        <img src={url} alt="" />
                        {activeCover?.file === file ? <span>✓</span> : null}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p>{t('social.coverImageHint')}</p>
                )}
              </div>
            ) : null}
            <label className="social-add-field">
              <span>{t('social.caption')}</span>
              <input value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={500} disabled={busy} />
            </label>
            {scope === 'project' ? (
              <label className="social-add-home">
                <input
                  type="checkbox"
                  checked={showOnHome}
                  onChange={(event) => setShowOnHome(event.target.checked)}
                  disabled={busy}
                />
                <span>{t('social.showOnHome')}</span>
              </label>
            ) : null}
            {busy ? (
              <div className="social-add-progress" role="status">
                <span style={{ width: `${progress}%` }} />
                <b>{progress}%</b>
              </div>
            ) : null}
            <footer className="social-add-actions">
              <button type="button" className="btn btn-secondary" onClick={closeAdd} disabled={busy}>
                {t('social.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-dark"
                onClick={upload}
                disabled={busy || !mode || !selectedFiles.length || (mode === 'highlight' && !highlightTitle.trim())}
              >
                {busy ? t('owner.uploading') : t('social.publish')}
              </button>
            </footer>
          </section>
        </div>
      ) : null}
      {isOwner && deleteTarget ? (
        <div className="social-add-backdrop social-delete-backdrop">
          <section
            className="social-add-dialog social-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="social-delete-title"
            aria-describedby="social-delete-message"
          >
            <h3 id="social-delete-title">{t('social.deleteTitle')}</h3>
            <p id="social-delete-message">{t('social.deleteConfirm')}</p>
            <footer className="social-add-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteBusy}
              >
                {t('social.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-dark"
                onClick={remove}
                disabled={deleteBusy}
              >
                {deleteBusy ? t('owner.uploading') : t('social.delete')}
              </button>
            </footer>
          </section>
        </div>
      ) : null}
      {viewer ? createPortal(
        <SocialViewer
          items={viewer.items}
          startAt={viewer.startAt}
          opener={viewer.opener}
          onClose={() => setViewer(null)}
          getInteractions={getSocialInteractions}
          toggleLike={toggleSocialLike}
          sendChat={sendChat}
          isAuthenticated={isAuthenticated}
          openAuth={openAuth}
          isOwner={isOwner}
          replyDraft={replyDraft}
          setReplyDraft={setReplyDraft}
          t={t}
        />,
        document.body,
      ) : null}
    </section>
  )
}
