import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import Spinner from '../components/Spinner'
import { useApp } from '../context/useApp'
import ProjectFields from '../components/ProjectFields'
import ModalPortal from '../components/ModalPortal'
import OwnerUsers from '../components/OwnerUsers'
import ChatThread from '../components/ChatThread'
import ChatCompose from '../components/ChatCompose'
import ChatFullscreenButton from '../components/ChatFullscreenButton'
import ChatFullscreenLayer from '../components/ChatFullscreenLayer'
import FileVisibilityButton from '../components/FileVisibilityButton'
import GalleryOrderList from '../components/GalleryOrderList'
import { useChatFullscreen } from '../hooks/useChatFullscreen'
import { resizeFloorDetails } from '../lib/floorDetails'
import { api } from '../lib/api'

const OWNER_TABS = ['overview', 'users', 'projects', 'chat']

const editHref = (id) => `/owner/projects/${encodeURIComponent(id)}`

function openPickedFile(file, event) {
  event.preventDefault()
  event.stopPropagation()
  if (!file) return
  const url = URL.createObjectURL(file)
  const opened = window.open(url, '_blank', 'noopener,noreferrer')
  if (!opened) {
    const link = document.createElement('a')
    link.href = url
    link.download = file.name || 'file'
    link.click()
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 120000)
}

function DraftFileList({ files, field, onRemove, onVisibilityChange, openLabel, t }) {
  if (!files.length) return null
  return (
    <ul className="upload-file-list">
      {files.map((entry, index) => {
        const file = entry.file || entry
        const visible = Boolean(entry.showBeforePurchase)
        return (
        <li key={`${file.name}-${index}`} className="upload-file-row">
          <button
            type="button"
            className="upload-file-open"
            onClick={(event) => openPickedFile(file, event)}
          >
            {file.name}
          </button>
          <FileVisibilityButton
            visible={visible}
            t={t}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onVisibilityChange(field, index, !visible)
            }}
          />
          <button
            type="button"
            aria-label={openLabel}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onRemove(field, index, file)
            }}
          >
            ×
          </button>
        </li>
        )
      })}
    </ul>
  )
}

export default function Owner() {
  const {
    isAuthenticated,
    isOwner,
    openAuth,
    t,
    addProject,
    removeProject,
    projects,
    listUsers,
    revokeProjectFromUser,
    getThread,
    sendChat,
    editChatMessage,
    deleteChatMessage,
    reactChatMessage,
    openChatThread,
    ownerStats,
    unreadChatCount,
    projectUploadProgress,
    resumeProjectUploads,
  } = useApp()

  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const [tab, setTab] = useState(OWNER_TABS.includes(tabParam) ? tabParam : 'overview')

  useEffect(() => {
    setTab(OWNER_TABS.includes(tabParam) ? tabParam : 'overview')
  }, [tabParam])

  const goTab = (id) => {
    setTab(id)
    if (id === 'overview') setSearchParams({})
    else setSearchParams({ tab: id })
  }
  const [deletingId, setDeletingId] = useState('')
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'exterior',
    price: '1800',
    areaSqm: '180',
    bedrooms: '3',
    bathrooms: '2',
    stories: '2',
    floorDetails: resizeFloorDetails([], 2, { bedrooms: 3, bathrooms: 2 }),
    widthM: '12',
    depthM: '15',
    garageCars: '2',
    style: 'modern',
    imageFile: null,
    galleryFiles: [],
    galleryVisibility: [],
    attachmentFiles: [],
    pdfFiles: [],
    zipFiles: [],
    extraFiles: [],
  })
  const [imagePreview, setImagePreview] = useState('')
  const [galleryPreviews, setGalleryPreviews] = useState([])
  const [busy, setBusy] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [formError, setFormError] = useState('')
  const [activeUserId, setActiveUserId] = useState('')
  const [chatFullscreen, setChatFullscreen] = useChatFullscreen()
  const chatUserParam = searchParams.get('user')
  useEffect(() => {
    if (chatUserParam) setActiveUserId(chatUserParam)
  }, [chatUserParam])
  const [pendingDelete, setPendingDelete] = useState(null)
  const [eskizPhone, setEskizPhone] = useState('')
  const [eskizAuthStatus, setEskizAuthStatus] = useState(null)
  const [eskizSmsResult, setEskizSmsResult] = useState(null)
  const [eskizBusy, setEskizBusy] = useState(false)
  const [eskizAttempted, setEskizAttempted] = useState(false)
  const users = listUsers()
  const resolvedUserId =
    activeUserId && users.some((item) => item.id === activeUserId)
      ? activeUserId
      : users[0]?.id || ''
  const thread = resolvedUserId ? getThread(resolvedUserId) : []
  const [chatReply, setChatReply] = useState(null)
  const activeUser = users.find((item) => item.id === resolvedUserId)

  useEffect(() => {
    if (resolvedUserId) openChatThread(resolvedUserId)
    setChatReply(null)
  }, [resolvedUserId, openChatThread])

  useEffect(() => {
    if (tab !== 'chat' || !resolvedUserId) return undefined
    const timer = window.setInterval(() => {
      openChatThread(resolvedUserId)
    }, 8000)
    return () => window.clearInterval(timer)
  }, [tab, resolvedUserId, openChatThread])

  useEffect(() => {
    if (!pendingDelete) return undefined
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape' && !deletingId) setPendingDelete(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [pendingDelete, deletingId])

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('owner.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }

  if (!isOwner) {
    return <Navigate to="/" replace />
  }

  const emptyForm = {
    name: '',
    description: '',
    category: 'exterior',
    price: '1800',
    areaSqm: '180',
    bedrooms: '3',
    bathrooms: '2',
    stories: '2',
    floorDetails: resizeFloorDetails([], 2, { bedrooms: 3, bathrooms: 2 }),
    widthM: '12',
    depthM: '15',
    garageCars: '2',
    style: 'modern',
    imageFile: null,
    galleryFiles: [],
    galleryVisibility: [],
    attachmentFiles: [],
    pdfFiles: [],
    zipFiles: [],
    extraFiles: [],
  }

  const resetForm = () => {
    setFormError('')
    setForm(emptyForm)
    setImagePreview('')
    setGalleryPreviews((prev) => {
      prev.forEach((url) => URL.revokeObjectURL(url))
      return []
    })
  }

  const onAddProject = async (event) => {
    event.preventDefault()
    setBusy(true)
    setUploadStatus('')
    const result = await addProject({
      ...form,
      floorDetails: resizeFloorDetails(form.floorDetails, form.stories, {
        bedrooms: form.bedrooms,
        bathrooms: form.bathrooms,
      }),
      onProgress: ({ current, total, name }) => setUploadStatus(`${current}/${total} · ${name}`),
    })
    setBusy(false)
    setUploadStatus('')
    if (!result.ok) {
      if (result.resumable) return
      const map = {
        validation: t('owner.projectError'),
        image_type: t('owner.errImageType'),
        pdf_type: t('owner.errPdfType'),
        zip_type: t('owner.errZipType'),
        files: t('owner.errFiles'),
      }
      setFormError(
        result.error === 'persistent_upload_storage_unavailable'
          ? t('owner.uploadStorageError')
          : map[result.error] || t('owner.projectError'),
      )
      return
    }
    resetForm()
  }

  const setFile = (key) => (event) => {
    const file = event.target.files?.[0] || null
    setForm((prev) => ({ ...prev, [key]: file }))
    if (key === 'imageFile' && file) {
      const url = URL.createObjectURL(file)
      setImagePreview(url)
    }
    if (key === 'imageFile' && !file) setImagePreview('')
  }

  const setGallery = (event) => {
    const incoming = Array.from(event.target.files || [])
    if (!incoming.length) return
    setForm((prev) => ({
      ...prev,
      galleryFiles: [...prev.galleryFiles, ...incoming],
      galleryVisibility: [...prev.galleryVisibility, ...incoming.map(() => true)],
    }))
    setGalleryPreviews((prev) => [
      ...prev,
      ...incoming.map((file) => URL.createObjectURL(file)),
    ])
    event.target.value = ''
  }

  const addFiles = (key) => (event) => {
    const incoming = Array.from(event.target.files || [])
    if (!incoming.length) return
    const entries = incoming.map((file) => ({ file, showBeforePurchase: false }))
    setForm((prev) => ({ ...prev, [key]: [...prev[key], ...entries] }))
    event.target.value = ''
  }

  const removeNamedFile = (key, index) => {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, i) => i !== index),
    }))
  }

  const askRemoveDraft = (field, index, file) => {
    const actualFile = file?.file || file
    setPendingDelete({
      kind: 'draft',
      id: `draft-${field}-${index}`,
      field,
      index,
      name: actualFile?.name || '',
    })
  }

  const removeGalleryFile = (index) => {
    setForm((prev) => ({
      ...prev,
      galleryFiles: prev.galleryFiles.filter((_, i) => i !== index),
      galleryVisibility: prev.galleryVisibility.filter((_, i) => i !== index),
    }))
    setGalleryPreviews((prev) => {
      const next = [...prev]
      const [removed] = next.splice(index, 1)
      if (removed) URL.revokeObjectURL(removed)
      return next
    })
  }

  const reorderGallery = (orderedItems) => {
    const order = orderedItems.map((item) => item.index)
    setForm((prev) => ({
      ...prev,
      galleryFiles: order.map((index) => prev.galleryFiles[index]),
      galleryVisibility: order.map((index) => prev.galleryVisibility[index]),
    }))
    setGalleryPreviews((prev) => order.map((index) => prev[index]))
  }

  const setDraftFileVisibility = (field, index, visible) => {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].map((entry, itemIndex) =>
        itemIndex === index ? { ...entry, showBeforePurchase: visible } : entry,
      ),
    }))
  }

  const publishing = busy || ['uploading', 'queued'].includes(projectUploadProgress?.status)

  const checkEskizAuth = async () => {
    setEskizBusy(true)
    setEskizSmsResult(null)
    try {
      const result = await api.checkEskizAuth()
      setEskizAuthStatus({ ok: true, httpStatus: result.eskizHttpStatus })
    } catch (err) {
      setEskizAuthStatus({
        ok: false,
        httpStatus: err?.data?.eskizHttpStatus ?? null,
        error: err?.code || 'eskiz_auth_request_failed',
      })
    } finally {
      setEskizBusy(false)
    }
  }

  const sendEskizTest = async (event) => {
    event.preventDefault()
    if (eskizBusy || eskizAttempted || !eskizAuthStatus?.ok) return
    setEskizBusy(true)
    setEskizAttempted(true)
    setEskizSmsResult(null)
    try {
      const result = await api.sendEskizTestSms(eskizPhone)
      setEskizSmsResult({
        accepted: result.smsAcceptedByEskiz,
        httpStatus: result.smsHttpStatus,
        providerStatus: result.smsApiStatus,
        responseBody: result.smsApiResponse,
        deliveryConfirmed: result.deliveryConfirmed,
      })
    } catch (err) {
      setEskizSmsResult({
        accepted: false,
        httpStatus: err?.data?.smsHttpStatus ?? null,
        providerStatus: err?.data?.smsApiStatus || null,
        responseBody: err?.data?.smsApiResponse || null,
        deliveryConfirmed: false,
        error: err?.code || 'eskiz_send_request_failed',
        alreadyAttempted: err?.code === 'eskiz_test_already_sent',
      })
    } finally {
      setEskizBusy(false)
    }
  }

  return (
    <div className={`container page-hero owner-page${tab === 'users' ? ' owner-page-wide' : ''}`}>
      <Reveal>
        <div className="projects-title-row">
          <div>
            <span className="section-kicker">{t('owner.kicker')}</span>
            <h1>{t('owner.title')}</h1>
          </div>
        </div>
      </Reveal>

      <div className="owner-tabs" role="tablist" aria-label={t('owner.title')}>
        {[
          ['overview', t('owner.tabOverview')],
          ['users', t('owner.tabUsers')],
          ['projects', t('owner.tabProjects')],
          ['chat', t('owner.tabChat')],
        ].map(([id, label]) => (
          <button
            type="button"
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'is-active' : ''}
            onClick={() => goTab(id)}
          >
            <span>
              <strong>{label}</strong>
            </span>
            {id === 'chat' && unreadChatCount ? (
              <em className="owner-tab-badge">{unreadChatCount}</em>
            ) : null}
          </button>
        ))}
      </div>

      <div className="owner-body">
      {tab === 'overview' ? (
        <Reveal className="owner-fill">
          <div className="owner-overview">
          <div className="owner-stats">
            <article>
              <strong>{ownerStats?.users ?? 0}</strong>
              <span>{t('owner.statUsers')}</span>
            </article>
            <article>
              <strong>{ownerStats?.projects ?? 0}</strong>
              <span>{t('owner.statProjects')}</span>
            </article>
            <article>
              <strong>{ownerStats?.customProjects ?? 0}</strong>
              <span>{t('owner.statCustom')}</span>
            </article>
            <article>
              <strong>{ownerStats?.orders ?? 0}</strong>
              <span>{t('owner.statOrders')}</span>
            </article>
          </div>
          <div className="owner-quick-actions">
            <button type="button" className="btn btn-primary" onClick={() => goTab('projects')}>
              {t('owner.addProject')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => goTab('users')}>
              {t('owner.tabUsers')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => goTab('chat')}>
              {t('owner.tabChat')}
              {unreadChatCount ? ` · ${unreadChatCount}` : ''}
            </button>
          </div>
          <section className="account-form-card owner-eskiz-test" aria-labelledby="owner-eskiz-test-title">
            <h2 id="owner-eskiz-test-title">{t('owner.eskizTestTitle')}</h2>
            <p>{t('owner.eskizTestDescription')}</p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={checkEskizAuth}
              disabled={eskizBusy}
            >
              {t('owner.eskizCheckAuth')}
            </button>
            {eskizAuthStatus ? (
              <p role="status" className={eskizAuthStatus.ok ? 'form-success' : 'form-error'}>
                {eskizAuthStatus.ok
                  ? `${t('owner.eskizAuthOk')} · HTTP ${eskizAuthStatus.httpStatus}`
                  : `${t('owner.eskizAuthFailed')} · HTTP ${eskizAuthStatus.httpStatus ?? '—'} · ${eskizAuthStatus.error}`}
              </p>
            ) : null}
            {eskizAuthStatus?.ok ? (
              <form className="owner-eskiz-test-form" onSubmit={sendEskizTest}>
                <label className="field">
                  <span>{t('owner.eskizPhone')}</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={eskizPhone}
                    onChange={(event) => setEskizPhone(event.target.value)}
                    required
                    disabled={eskizBusy || eskizAttempted}
                  />
                </label>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={eskizBusy || eskizAttempted || !eskizPhone.trim()}
                >
                  {eskizBusy ? t('owner.eskizWorking') : t('owner.eskizSendTest')}
                </button>
              </form>
            ) : null}
            {eskizSmsResult ? (
              <div role="status" className="owner-eskiz-result">
                <p className={eskizSmsResult.accepted ? 'form-success' : 'form-error'}>
                  {eskizSmsResult.alreadyAttempted
                    ? t('owner.eskizAlreadyAttempted')
                    : eskizSmsResult.accepted
                      ? `${t('owner.eskizAccepted')} · HTTP ${eskizSmsResult.httpStatus} · ${eskizSmsResult.providerStatus}`
                      : `${t('owner.eskizRejected')} · HTTP ${eskizSmsResult.httpStatus ?? '—'} · ${eskizSmsResult.error}`}
                </p>
                {eskizSmsResult.responseBody ? (
                  <pre className="owner-eskiz-response">{eskizSmsResult.responseBody}</pre>
                ) : null}
                <p>{t('owner.eskizDeliveryUnconfirmed')}</p>
              </div>
            ) : null}
          </section>
          </div>
        </Reveal>
      ) : null}

      {tab === 'projects' ? (
        <div className="owner-projects-layout">
          <form className="account-form-card owner-plan-form" onSubmit={onAddProject}>
              <header className="owner-project-form-heading">
                <div>
                  <span className="section-kicker">{t('owner.projectDetails')}</span>
                  <h2>{t('owner.addProject')}</h2>
                </div>
                <span className="owner-project-form-step">{t('owner.publishStep')}</span>
              </header>

              <fieldset className="project-publish-fields" disabled={publishing}>
                <ProjectFields form={form} setForm={setForm} t={t} />
                <div className="owner-upload-grid">
                <label className={`upload-box ${form.imageFile ? 'has-file' : ''}`}>
                  <strong>{t('owner.coverImage')}</strong>
                  <small>{t('owner.coverHint')}</small>
                  <span className="upload-pick">
                    {form.imageFile ? t('owner.changeFile') : t('owner.chooseFile')}
                  </span>
                  <input type="file" accept="image/*" onChange={setFile('imageFile')} />
                  {imagePreview ? <img src={imagePreview} alt="" className="upload-preview" /> : null}
                  {form.imageFile ? (
                    <button
                      type="button"
                      className="upload-file-open"
                      onClick={(event) => openPickedFile(form.imageFile, event)}
                    >
                      {form.imageFile.name}
                    </button>
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
                <label className={`upload-box is-wide ${form.galleryFiles.length ? 'has-file' : ''}`}>
                  <strong>{t('owner.galleryImages')}</strong>
                  <small>{t('owner.galleryHint')}</small>
                  <span className="upload-pick">
                    {form.galleryFiles.length ? t('owner.addMoreFiles') : t('owner.chooseFile')}
                  </span>
                  <input type="file" accept="image/*" multiple onChange={setGallery} />
                  {galleryPreviews.length ? (
                    <GalleryOrderList
                      items={galleryPreviews.map((src, index) => ({ src, key: src, index }))}
                      onReorder={reorderGallery}
                      label={t('owner.dragToReorder')}
                      renderItem={(item) => (
                        <div className="gallery-preview-item">
                          <img src={item.src} alt="" loading="lazy" decoding="async" />
                          <FileVisibilityButton
                            visible={Boolean(form.galleryVisibility[item.index])}
                            t={t}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              setForm((prev) => ({
                                ...prev,
                                galleryVisibility: prev.galleryVisibility.map((value, itemIndex) =>
                                  itemIndex === item.index ? !value : value,
                                ),
                              }))
                            }}
                          />
                          <button
                            type="button"
                            className="gallery-preview-remove"
                            aria-label={t('owner.removeFile')}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              askRemoveDraft('gallery', item.index, form.galleryFiles[item.index])
                            }}
                          >
                            ×
                          </button>
                        </div>
                      )}
                    />
                  ) : null}
                  {form.galleryFiles.length ? (
                    <em className="upload-name">{`${form.galleryFiles.length} ${t('owner.photos')}`}</em>
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
                <label className={`upload-box is-wide ${form.attachmentFiles.length ? 'has-file' : ''}`}>
                  <strong>{t('owner.projectFiles')}</strong>
                  <small>{t('owner.anyFileHint')}</small>
                  <span className="upload-pick">
                    {form.attachmentFiles.length ? t('owner.addMoreFiles') : t('owner.chooseFile')}
                  </span>
                  <input type="file" multiple onChange={addFiles('attachmentFiles')} />
                  {form.attachmentFiles.length ? (
                    <DraftFileList
                      files={form.attachmentFiles}
                      field="attachmentFiles"
                      onRemove={askRemoveDraft}
                      onVisibilityChange={setDraftFileVisibility}
                      openLabel={t('owner.removeFile')}
                      t={t}
                    />
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
                </div>
              </fieldset>

              {formError ? <p className="form-error">{formError}</p> : null}
              {projectUploadProgress && projectUploadProgress.status !== 'complete' ? (
                <section className="project-publish-progress" aria-live="polite">
                  <div className="project-publish-progress-heading">
                    <strong>{t(projectUploadProgress.status === 'paused' ? 'owner.uploadPaused' : 'owner.uploading')}</strong>
                    <b>{Number(projectUploadProgress.percent).toFixed(2)}%</b>
                  </div>
                  <progress max="100" value={projectUploadProgress.percent} />
                  <div className="project-publish-progress-meta">
                    <span>{projectUploadProgress.current}/{projectUploadProgress.total}</span>
                    <span title={projectUploadProgress.name}>{projectUploadProgress.name}</span>
                  </div>
                  <span className="project-publish-file-progress">
                    {t('owner.currentFileProgress')} {Number(projectUploadProgress.filePercent || 0).toFixed(1)}%
                  </span>
                  {projectUploadProgress.status === 'paused' ? (
                    <div className="project-publish-resume">
                      <p>
                        {t(
                          projectUploadProgress.error === 'upload_storage_failed'
                            ? 'owner.uploadStorageError'
                            : 'owner.uploadPausedHint',
                        )}
                      </p>
                      <button type="button" className="btn btn-secondary" onClick={resumeProjectUploads}>
                        {t('owner.resumeUpload')}
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}
              {uploadStatus && !projectUploadProgress ? <p className="upload-status">{t('owner.uploading')} {uploadStatus}</p> : null}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={publishing}
              >
                {publishing ? (
                  <>
                    <Spinner />
                    {t('owner.publishing')}
                  </>
                ) : (
                  t('owner.publish')
                )}
              </button>
            </form>

          <aside className="account-form-card owner-catalog">
            <h2>{t('owner.myProjects')}</h2>
            {!projects.length ? (
              <p className="owner-catalog-empty">{t('owner.noCustom')}</p>
            ) : (
              <ul className="owner-project-list">
                {projects.map((project) => (
                  <li
                    key={project.id}
                    className="is-clickable"
                    onClick={(event) => {
                      if (event.target.closest('a, button')) return
                      navigate(editHref(project.id))
                    }}
                  >
                    <div className="owner-project-head">
                    <div className="owner-project-meta">
                      {project.coverImage ? (
                        <img src={project.coverImage} alt="" />
                      ) : (
                        <span className="owner-project-fallback" aria-hidden="true" />
                      )}
                      <div>
                        <strong>{project.name}</strong>
                        <small>
                          ${Number(project.price || 0).toLocaleString()}
                          {project.category ? ` · ${project.category}` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="owner-project-actions">
                      <Link
                        to={editHref(project.id)}
                        className="owner-icon-btn"
                        aria-label={t('owner.edit')}
                        title={t('owner.edit')}
                      >
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path
                            d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinejoin="round"
                          />
                          <path d="m13.5 6.5 4 4" stroke="currentColor" strokeWidth="1.7" />
                        </svg>
                      </Link>
                      <button
                        type="button"
                        className="owner-icon-btn is-danger"
                        aria-label={t('owner.delete')}
                        title={t('owner.delete')}
                        disabled={deletingId === project.id}
                        onClick={() =>
                          setPendingDelete({ kind: 'project', id: project.id, name: project.name })
                        }
                      >
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path
                            d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      ) : null}

      {tab === 'users' ? <OwnerUsers users={users} t={t} /> : null}

      {tab === 'chat' ? (
        <ChatFullscreenLayer active={chatFullscreen} className="chat-layout">
          <aside className="chat-users">
            <h2>{t('owner.users')}</h2>
            {!users.length ? (
              <p>{t('owner.noUsers')}</p>
            ) : (
              users.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={item.id === resolvedUserId ? 'is-active' : ''}
                  onClick={() => setActiveUserId(item.id)}
                >
                  <strong>
                    {`${item.firstName || ''} ${item.lastName || ''}`.trim() || item.login}
                  </strong>
                  <small>
                    {item.publicId ? `#${item.publicId} · ` : ''}
                    {item.login}
                  </small>
                </button>
              ))
            )}
          </aside>

          <div className="chat-panel">
            <div className="chat-panel-head">
              <div>
                <strong>
                  {activeUser
                    ? `${activeUser.firstName || ''} ${activeUser.lastName || ''}`.trim() || activeUser.login
                    : t('owner.selectUser')}
                </strong>
                {activeUser ? <small>{activeUser.login}</small> : null}
              </div>
              <ChatFullscreenButton
                isFullscreen={chatFullscreen}
                onClick={() => setChatFullscreen((value) => !value)}
                t={t}
              />
            </div>

            <ChatThread
              messages={thread}
              mineRole="owner"
              emptyLabel={t('owner.chatEmpty')}
              onEdit={(id, text) => editChatMessage(id, text, resolvedUserId)}
              onDelete={(id) => deleteChatMessage(id, resolvedUserId)}
              onReact={(id, emoji) => reactChatMessage(id, emoji, resolvedUserId)}
              onReply={setChatReply}
            />

            <ChatCompose
              placeholder={t('owner.chatPlaceholder')}
              disabled={!resolvedUserId}
              t={t}
              reply={chatReply}
              onCancelReply={() => setChatReply(null)}
              onSend={async (payload) => {
                const result = await sendChat({ ...payload, reply: chatReply }, resolvedUserId)
                if (result?.ok) setChatReply(null)
                return result
              }}
            />
          </div>
        </ChatFullscreenLayer>
      ) : null}
      </div>

      {pendingDelete ? (
        <ModalPortal>
        <div
          className="modal-backdrop confirm-backdrop"
          onClick={() => {
            if (!deletingId) setPendingDelete(null)
          }}
        >
          <div
            className="confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-delete-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="confirm-icon" aria-hidden="true">
              !
            </span>
            <h2 id="owner-delete-title">
              {pendingDelete.kind === 'project'
                ? t('owner.deleteTitle')
                : pendingDelete.kind === 'revoke'
                  ? t('owner.revokeTitle')
                  : t('owner.deleteFileTitle')}
            </h2>
            <p>
              {pendingDelete.kind === 'project'
                ? t('owner.deleteConfirm')
                : pendingDelete.kind === 'revoke'
                  ? t('owner.revokeConfirm')
                  : t('owner.deleteFileConfirm')}
              {pendingDelete.name ? (
                <>
                  {' '}
                  <strong>{pendingDelete.name}</strong>
                </>
              ) : null}
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={Boolean(deletingId)}
                onClick={() => setPendingDelete(null)}
              >
                {t('owner.dismiss')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={Boolean(deletingId)}
                onClick={async () => {
                  if (pendingDelete.kind === 'draft') {
                    if (pendingDelete.field === 'gallery') {
                      removeGalleryFile(pendingDelete.index)
                    } else {
                      removeNamedFile(pendingDelete.field, pendingDelete.index)
                    }
                    setPendingDelete(null)
                    return
                  }
                  if (pendingDelete.kind === 'revoke') {
                    setDeletingId(pendingDelete.id)
                    const result = await revokeProjectFromUser(
                      pendingDelete.userId,
                      pendingDelete.projectId,
                    )
                    setDeletingId('')
                    if (result?.ok) setPendingDelete(null)
                    return
                  }
                  const id = pendingDelete.id
                  setDeletingId(id)
                  const result = await removeProject(id)
                  setDeletingId('')
                  if (result?.ok) {
                    setPendingDelete(null)
                  }
                }}
              >
                {deletingId ? (
                  <>
                    <Spinner />
                    {t('owner.deleting')}
                  </>
                ) : (
                  t('owner.deleteYes')
                )}
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      ) : null}
    </div>
  )
}
