import { useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import SelectMenu from '../components/SelectMenu'
import Spinner from '../components/Spinner'
import { useApp } from '../context/useApp'
import { projectAttachments, fileChipLabel } from '../lib/projectFiles'
import { styleOptions } from '../lib/styles'
import ModalPortal from '../components/ModalPortal'
import OwnerUsers from '../components/OwnerUsers'

const OWNER_TABS = ['overview', 'users', 'projects', 'chat']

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

function DraftFileList({ files, field, onRemove, openLabel }) {
  if (!files.length) return null
  return (
    <ul className="upload-file-list">
      {files.map((file, index) => (
        <li key={`${file.name}-${index}`} className="upload-file-row">
          <button
            type="button"
            className="upload-file-open"
            onClick={(event) => openPickedFile(file, event)}
          >
            {file.name}
          </button>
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
      ))}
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
    updateProject,
    addProjectFiles,
    removeProjectFile,
    removeProject,
    downloadProjectFile,
    projects,
    listUsers,
    grantProjectToUser,
    revokeProjectFromUser,
    getThread,
    sendChat,
    openChatThread,
    ownerStats,
    unreadChatCount,
  } = useApp()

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
  const threadEndRef = useRef(null)
  const [deletingId, setDeletingId] = useState('')
  const [deletingFileId, setDeletingFileId] = useState('')
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'exterior',
    price: '1800',
    areaSqm: '180',
    bedrooms: '3',
    bathrooms: '2',
    stories: '2',
    widthM: '12',
    depthM: '15',
    garageCars: '2',
    style: 'modern',
    imageFile: null,
    galleryFiles: [],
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
  const [draft, setDraft] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleteWait, setDeleteWait] = useState(5)
  const [editingId, setEditingId] = useState('')
  const formRef = useRef(null)
  const editingProject = editingId ? projects.find((item) => item.id === editingId) : null

  const users = listUsers()
  const resolvedUserId =
    activeUserId && users.some((item) => item.id === activeUserId)
      ? activeUserId
      : users[0]?.id || ''
  const thread = resolvedUserId ? getThread(resolvedUserId) : []
  const activeUser = users.find((item) => item.id === resolvedUserId)

  useEffect(() => {
    if (resolvedUserId) openChatThread(resolvedUserId)
  }, [resolvedUserId, openChatThread])

  useEffect(() => {
    if (tab !== 'chat' || !resolvedUserId) return undefined
    const timer = window.setInterval(() => {
      openChatThread(resolvedUserId)
    }, 8000)
    return () => window.clearInterval(timer)
  }, [tab, resolvedUserId, openChatThread])

  useEffect(() => {
    if (tab !== 'chat') return
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [tab, thread.length, thread[thread.length - 1]?.id])

  useEffect(() => {
    if (!pendingDelete) return undefined
    setDeleteWait(3)
    const timer = window.setInterval(() => {
      setDeleteWait((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [pendingDelete?.kind, pendingDelete?.id, pendingDelete?.field, pendingDelete?.index])

  useEffect(() => {
    if (!pendingDelete) return undefined
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape' && !deletingId && !deletingFileId) setPendingDelete(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [pendingDelete, deletingId, deletingFileId])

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
    widthM: '12',
    depthM: '15',
    garageCars: '2',
    style: 'modern',
    imageFile: null,
    galleryFiles: [],
    pdfFiles: [],
    zipFiles: [],
    extraFiles: [],
  }

  const resetForm = () => {
    setEditingId('')
    setFormError('')
    setForm(emptyForm)
    setImagePreview('')
    setGalleryPreviews((prev) => {
      prev.forEach((url) => URL.revokeObjectURL(url))
      return []
    })
  }

  const startEdit = (project) => {
    const text = (value) => {
      if (!value) return ''
      if (typeof value === 'string') return value
      return value.uz || value.en || value.ru || ''
    }
    const asText = (value, fallback = '') =>
      value === null || value === undefined ? fallback : String(value)
    setGalleryPreviews((prev) => {
      prev.forEach((url) => URL.revokeObjectURL(url))
      return []
    })
    setFormError('')
    setEditingId(project.id)
    setForm({
      ...emptyForm,
      name: project.name || '',
      description: text(project.description),
      category: project.category === 'interior' ? 'interior' : 'exterior',
      style: project.style || 'modern',
      price: asText(project.price),
      areaSqm: asText(project.areaSqm),
      bedrooms: asText(project.bedrooms, '0'),
      bathrooms: asText(project.bathrooms, '0'),
      stories: asText(project.stories, '1'),
      widthM: asText(project.widthM, '0'),
      depthM: asText(project.depthM, '0'),
      garageCars: asText(project.garageCars, '0'),
    })
    setImagePreview(project.coverImage || '')
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const onAddProject = async (event) => {
    event.preventDefault()
    setBusy(true)
    setUploadStatus('')
    const payload = {
      ...form,
      onProgress: ({ current, total, name }) => {
        setUploadStatus(`${current}/${total} · ${name}`)
      },
    }
    const result = editingId
      ? await updateProject(editingId, payload)
      : await addProject(payload)
    setBusy(false)
    setUploadStatus('')
    if (!result.ok) {
      const map = {
        validation: t('owner.projectError'),
        image_type: t('owner.errImageType'),
        pdf_type: t('owner.errPdfType'),
        zip_type: t('owner.errZipType'),
        files: t('owner.errFiles'),
      }
      setFormError(map[result.error] || t('owner.projectError'))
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
    if (key === 'imageFile' && !file) setImagePreview(editingProject?.coverImage || '')
  }

  const setGallery = (event) => {
    const incoming = Array.from(event.target.files || [])
    if (!incoming.length) return
    setForm((prev) => ({
      ...prev,
      galleryFiles: [...prev.galleryFiles, ...incoming],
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
    setForm((prev) => ({ ...prev, [key]: [...prev[key], ...incoming] }))
    event.target.value = ''
  }

  const removeNamedFile = (key, index) => {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, i) => i !== index),
    }))
  }

  const askRemoveDraft = (field, index, file) => {
    setPendingDelete({
      kind: 'draft',
      id: `draft-${field}-${index}`,
      field,
      index,
      name: file?.name || '',
    })
  }

  const removeGalleryFile = (index) => {
    setForm((prev) => ({
      ...prev,
      galleryFiles: prev.galleryFiles.filter((_, i) => i !== index),
    }))
    setGalleryPreviews((prev) => {
      const next = [...prev]
      const [removed] = next.splice(index, 1)
      if (removed) URL.revokeObjectURL(removed)
      return next
    })
  }

  const onSend = (event) => {
    event.preventDefault()
    if (!resolvedUserId || !draft.trim()) return
    sendChat(draft, resolvedUserId)
    setDraft('')
  }

  return (
    <div className="container page-hero owner-page">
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
          ['overview', t('owner.tabOverview'), t('owner.tabOverviewHint')],
          ['users', t('owner.tabUsers'), t('owner.tabUsersHint')],
          ['projects', t('owner.tabProjects'), t('owner.tabProjectsHint')],
          ['chat', t('owner.tabChat'), t('owner.tabChatHint')],
        ].map(([id, label, hint]) => (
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
              <small>{hint}</small>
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
          </div>
        </Reveal>
      ) : null}

      {tab === 'projects' ? (
        <div className="owner-projects-layout">
          <form
            ref={formRef}
            className={`account-form-card owner-plan-form${editingId ? ' is-editing' : ''}`}
            onSubmit={onAddProject}
          >
              <div className="owner-form-head">
                <h2>{editingId ? t('owner.editProject') : t('owner.addProject')}</h2>
                {editingId ? (
                  <button type="button" className="btn btn-secondary" onClick={resetForm} disabled={busy}>
                    {t('owner.cancelEdit')}
                  </button>
                ) : null}
              </div>
              {editingProject ? (
                <p className="owner-form-editing">
                  {t('owner.editingNow')} <strong>{editingProject.name}</strong>
                </p>
              ) : null}

              <div className="field-row">
                <label className="field">
                  <span>{t('owner.projectName')}</span>
                  <input
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    required
                  />
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>{t('owner.projectCategory')}</span>
                  <SelectMenu
                    aria-label={t('owner.projectCategory')}
                    value={form.category}
                    onChange={(category) => setForm((prev) => ({
                      ...prev,
                      category,
                    }))}
                    options={[
                      { value: 'interior', label: t('owner.catInterior') },
                      { value: 'exterior', label: t('owner.catExterior') },
                    ]}
                  />
                </label>
                <label className="field">
                  <span>{t('owner.style')}</span>
                  <SelectMenu
                    aria-label={t('owner.style')}
                    value={form.style}
                    onChange={(style) => setForm((prev) => ({ ...prev, style }))}
                    options={styleOptions()}
                  />
                </label>
              </div>

              <div className="field-row triple">
                <label className="field">
                  <span>{t('owner.projectPrice')}</span>
                  <input
                    type="number"
                    min="1"
                    value={form.price}
                    onChange={(e) => setForm((prev) => ({ ...prev, price: e.target.value }))}
                    required
                  />
                </label>
                <label className="field">
                  <span>{t('owner.areaSqm')}</span>
                  <input
                    type="number"
                    min="1"
                    value={form.areaSqm}
                    onChange={(e) => setForm((prev) => ({ ...prev, areaSqm: e.target.value }))}
                    required
                  />
                </label>
                <label className="field">
                  <span>{t('owner.stories')}</span>
                  <input
                    type="number"
                    min="1"
                    value={form.stories}
                    onChange={(e) => setForm((prev) => ({ ...prev, stories: e.target.value }))}
                  />
                </label>
              </div>

              <div className="field-row triple">
                <label className="field">
                  <span>{t('owner.bedrooms')}</span>
                  <input
                    type="number"
                    min="0"
                    value={form.bedrooms}
                    onChange={(e) => setForm((prev) => ({ ...prev, bedrooms: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>{t('owner.bathrooms')}</span>
                  <input
                    type="number"
                    min="0"
                    value={form.bathrooms}
                    onChange={(e) => setForm((prev) => ({ ...prev, bathrooms: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>{t('owner.garage')}</span>
                  <input
                    type="number"
                    min="0"
                    value={form.garageCars}
                    onChange={(e) => setForm((prev) => ({ ...prev, garageCars: e.target.value }))}
                  />
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>{t('owner.widthM')}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={form.widthM}
                    onChange={(e) => setForm((prev) => ({ ...prev, widthM: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>{t('owner.depthM')}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={form.depthM}
                    onChange={(e) => setForm((prev) => ({ ...prev, depthM: e.target.value }))}
                  />
                </label>
              </div>

              <label className="field">
                <span>{t('owner.projectDesc')}</span>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  required
                />
              </label>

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
                  {editingProject?.gallery?.length ? (
                    <div className="gallery-previews is-existing">
                      {editingProject.gallery.map((item) => (
                        <div key={item.id} className="gallery-preview-item">
                          <img src={item.url} alt="" />
                          <button
                            type="button"
                            className="gallery-preview-remove"
                            aria-label={t('owner.removeFile')}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              setPendingDelete({
                                kind: 'file',
                                id: item.id,
                                projectId: editingProject.id,
                                name: item.name,
                              })
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {galleryPreviews.length ? (
                    <div className="gallery-previews">
                      {galleryPreviews.map((src, index) => (
                        <div key={`${src}-${index}`} className="gallery-preview-item">
                          <img src={src} alt="" />
                          <button
                            type="button"
                            className="gallery-preview-remove"
                            aria-label={t('owner.removeFile')}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              askRemoveDraft('gallery', index, form.galleryFiles[index])
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {form.galleryFiles.length ? (
                    <em className="upload-name">{`${form.galleryFiles.length} ${t('owner.photos')}`}</em>
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
                <label className={`upload-box is-wide ${form.pdfFiles.length ? 'has-file' : ''}`}>
                  <strong>{t('owner.pdfFile')}</strong>
                  <small>{t('owner.pdfHint')}</small>
                  <span className="upload-pick">
                    {form.pdfFiles.length ? t('owner.addMoreFiles') : t('owner.chooseFile')}
                  </span>
                  <input type="file" accept="application/pdf,.pdf" multiple onChange={addFiles('pdfFiles')} />
                  {form.pdfFiles.length ? (
                    <DraftFileList
                      files={form.pdfFiles}
                      field="pdfFiles"
                      onRemove={askRemoveDraft}
                      openLabel={t('owner.removeFile')}
                    />
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
                <label className={`upload-box is-wide ${form.zipFiles.length ? 'has-file' : ''}`}>
                  <strong>{t('owner.zipFile')}</strong>
                  <small>{t('owner.zipHint')}</small>
                  <span className="upload-pick">
                    {form.zipFiles.length ? t('owner.addMoreFiles') : t('owner.chooseFile')}
                  </span>
                  <input type="file" accept=".zip,application/zip" multiple onChange={addFiles('zipFiles')} />
                  {form.zipFiles.length ? (
                    <DraftFileList
                      files={form.zipFiles}
                      field="zipFiles"
                      onRemove={askRemoveDraft}
                      openLabel={t('owner.removeFile')}
                    />
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
                <label className={`upload-box is-wide ${form.extraFiles.length ? 'has-file' : ''}`}>
                  <strong>{t('owner.extraFiles')}</strong>
                  <small>{t('owner.extraHint')}</small>
                  <span className="upload-pick">
                    {form.extraFiles.length ? t('owner.addMoreFiles') : t('owner.chooseFile')}
                  </span>
                  <input type="file" multiple onChange={addFiles('extraFiles')} />
                  {form.extraFiles.length ? (
                    <DraftFileList
                      files={form.extraFiles}
                      field="extraFiles"
                      onRemove={askRemoveDraft}
                      openLabel={t('owner.removeFile')}
                    />
                  ) : (
                    <em className="upload-empty">{t('owner.noFile')}</em>
                  )}
                </label>
              </div>

              {formError ? <p className="form-error">{formError}</p> : null}
              {uploadStatus ? <p className="upload-status">{t('owner.uploading')} {uploadStatus}</p> : null}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? (
                  <>
                    <Spinner />
                    {editingId ? t('owner.saving') : t('owner.publishing')}
                  </>
                ) : editingId ? (
                  t('owner.saveChanges')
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
                  <li key={project.id} className={project.id === editingId ? 'is-editing' : ''}>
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
                      <button
                        type="button"
                        className="owner-icon-btn"
                        aria-label={t('owner.edit')}
                        title={t('owner.edit')}
                        disabled={busy}
                        onClick={() => startEdit(project)}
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
                      </button>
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
                    <div className="owner-project-files">
                      {projectAttachments(project).length ? (
                        <ul className="upload-file-list">
                          {projectAttachments(project).map((file) => (
                            <li key={file.id} className="upload-file-row">
                              <button
                                type="button"
                                className="upload-file-open"
                                onClick={() => downloadProjectFile(project, file)}
                              >
                                {fileChipLabel(file)}
                              </button>
                              <button
                                type="button"
                                className="upload-file-delete"
                                aria-label={t('owner.removeFile')}
                                disabled={deletingFileId === file.id}
                                onClick={() =>
                                  setPendingDelete({
                                    kind: 'file',
                                    id: file.id,
                                    projectId: project.id,
                                    name: fileChipLabel(file),
                                  })
                                }
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="owner-catalog-empty">{t('owner.noFilesYet')}</p>
                      )}
                      <label className="owner-add-files">
                        <span>{t('owner.addFiles')}</span>
                        <input
                          type="file"
                          multiple
                          onChange={async (event) => {
                            const incoming = Array.from(event.target.files || [])
                            event.target.value = ''
                            if (!incoming.length) return
                            await addProjectFiles(project.id, incoming)
                          }}
                        />
                      </label>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      ) : null}

      {tab === 'users' ? (
        <OwnerUsers
          users={users}
          projects={projects}
          onGrant={grantProjectToUser}
          onAskRevoke={(user, projectId, name) =>
            setPendingDelete({
              kind: 'revoke',
              id: `revoke-${user.id}-${projectId}`,
              userId: user.id,
              projectId,
              name: `${name} → #${user.publicId || user.login}`,
            })
          }
          onMessage={(userId) => {
            setActiveUserId(userId)
            goTab('chat')
          }}
          t={t}
        />
      ) : null}

      {tab === 'chat' ? (
        <div className="chat-layout">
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
              <strong>
                {activeUser
                  ? `${activeUser.firstName || ''} ${activeUser.lastName || ''}`.trim() || activeUser.login
                  : t('owner.selectUser')}
              </strong>
              {activeUser ? <small>{activeUser.login}</small> : null}
            </div>

            <div className="chat-thread">
              {!thread.length ? (
                <p className="chat-empty">{t('owner.chatEmpty')}</p>
              ) : (
                thread.map((message) => (
                  <div
                    key={message.id}
                    className={`chat-bubble ${message.fromRole === 'owner' ? 'is-mine' : ''}`}
                  >
                    <p>{message.text}</p>
                    <small>{new Date(message.createdAt).toLocaleString()}</small>
                  </div>
                ))
              )}
              <div ref={threadEndRef} />
            </div>

            <form className="chat-compose" onSubmit={onSend}>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('owner.chatPlaceholder')}
                disabled={!resolvedUserId}
              />
              <button type="submit" className="btn btn-primary" disabled={!resolvedUserId}>
                {t('owner.send')}
              </button>
            </form>
          </div>
        </div>
      ) : null}
      </div>

      {pendingDelete ? (
        <ModalPortal>
        <div
          className="modal-backdrop confirm-backdrop"
          onClick={() => {
            if (!deletingId && !deletingFileId) setPendingDelete(null)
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
                disabled={Boolean(deletingId || deletingFileId)}
                onClick={() => setPendingDelete(null)}
              >
                {t('owner.dismiss')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleteWait > 0 || Boolean(deletingId || deletingFileId)}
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
                  if (pendingDelete.kind === 'file') {
                    const fileId = pendingDelete.id
                    setDeletingFileId(fileId)
                    await removeProjectFile(pendingDelete.projectId, fileId)
                    setDeletingFileId('')
                    setPendingDelete(null)
                    return
                  }
                  const id = pendingDelete.id
                  setDeletingId(id)
                  const result = await removeProject(id)
                  setDeletingId('')
                  if (result?.ok) {
                    if (id === editingId) resetForm()
                    setPendingDelete(null)
                  }
                }}
              >
                {deletingId || deletingFileId ? (
                  <>
                    <Spinner />
                    {t('owner.deleting')}
                  </>
                ) : deleteWait > 0 ? (
                  `${t('owner.deleteYes')} (${deleteWait})`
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
