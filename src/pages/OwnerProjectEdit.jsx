import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import Spinner from '../components/Spinner'
import ModalPortal from '../components/ModalPortal'
import ProjectFields from '../components/ProjectFields'
import FileVisibilityButton from '../components/FileVisibilityButton'
import GalleryOrderList from '../components/GalleryOrderList'
import { useApp } from '../context/useApp'
import { projectAttachments, fileChipLabel } from '../lib/projectFiles'
import { resizeFloorDetails } from '../lib/floorDetails'

const BACK_HREF = '/owner?tab=projects'

function formFromProject(project) {
  const text = (value) => {
    if (!value) return ''
    if (typeof value === 'string') return value
    return value.uz || value.en || value.ru || ''
  }
  const asText = (value, fallback = '') =>
    value === null || value === undefined ? fallback : String(value)
  return {
    name: project.name || '',
    description: text(project.description),
    category: project.category === 'interior' ? 'interior' : 'exterior',
    style: project.style || 'modern',
    price: asText(project.price),
    areaSqm: asText(project.areaSqm),
    bedrooms: asText(project.bedrooms, '0'),
    bathrooms: asText(project.bathrooms, '0'),
    stories: asText(project.stories, '1'),
    floorDetails: resizeFloorDetails(
      project.floorDetails,
      project.stories,
      { bedrooms: project.bedrooms, bathrooms: project.bathrooms },
    ),
    widthM: asText(project.widthM, '0'),
    depthM: asText(project.depthM, '0'),
    garageCars: asText(project.garageCars, '0'),
  }
}

function PickButton({ label, accept, multiple = false, onFiles, disabled }) {
  return (
    <label className={`owner-add-files${disabled ? ' is-disabled' : ''}`}>
      <span>{label}</span>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files || [])
          event.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}

function EditView({ project }) {
  const {
    t,
    updateProject,
    addProjectFiles,
    removeProjectFile,
    updateProjectFileVisibility,
    reorderProjectGallery,
    removeProject,
    downloadProjectFile,
  } = useApp()
  const navigate = useNavigate()
  const [form, setForm] = useState(() => formFromProject(project))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [uploading, setUploading] = useState('')
  const [pending, setPending] = useState(null)
  const [removing, setRemoving] = useState(false)
  const attachments = projectAttachments(project)
  const gallery = project.gallery || []

  useEffect(() => {
    if (!pending) return undefined
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape' && !removing) setPending(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [pending, removing])

  const onSave = async (event) => {
    event.preventDefault()
    setSaving(true)
    const result = await updateProject(project.id, {
      ...form,
      floorDetails: resizeFloorDetails(form.floorDetails, form.stories),
    })
    setSaving(false)
    setFormError(result.ok ? '' : t('owner.projectError'))
  }

  const upload = (kind) => async (files) => {
    setUploading(kind || 'file')
    await addProjectFiles(project.id, files, kind)
    setUploading('')
  }

  const confirm = async () => {
    if (!pending) return
    setRemoving(true)
    if (pending.kind === 'project') {
      const result = await removeProject(project.id)
      setRemoving(false)
      if (result?.ok) navigate(BACK_HREF, { replace: true })
      return
    }
    await removeProjectFile(project.id, pending.id)
    setRemoving(false)
    setPending(null)
  }

  return (
    <div className="container page-hero owner-edit-page">
      <Reveal>
        <Link to={BACK_HREF} className="owner-edit-back">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          {t('owner.backToProjects')}
        </Link>
        <div className="owner-edit-title">
          <div>
            <span className="section-kicker">{t('owner.editProject')}</span>
            <h1>{project.name}</h1>
          </div>
          <div className="owner-edit-title-actions">
            <Link to={`/projects/${encodeURIComponent(project.id)}`} className="btn btn-secondary">
              {t('owner.viewOnSite')}
            </Link>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setPending({ kind: 'project', name: project.name })}
            >
              {t('owner.delete')}
            </button>
          </div>
        </div>
      </Reveal>

      <div className="owner-edit-layout">
        <form className="account-form-card owner-plan-form" onSubmit={onSave}>
          <h2>{t('owner.projectDetails')}</h2>
          <ProjectFields form={form} setForm={setForm} t={t} />
          {formError ? <p className="form-error">{formError}</p> : null}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? (
              <>
                <Spinner />
                {t('owner.saving')}
              </>
            ) : (
              t('owner.saveChanges')
            )}
          </button>
        </form>

        <div className="owner-edit-side">
          <section className="account-form-card owner-edit-card">
            <header>
              <h2>{t('owner.coverImage')}</h2>
              <PickButton
                label={uploading === 'image' ? t('owner.uploading') : t('owner.changeFile')}
                accept="image/*"
                disabled={Boolean(uploading)}
                onFiles={upload('image')}
              />
            </header>
            {project.coverImage ? (
              <img className="owner-edit-cover" src={project.coverImage} alt="" />
            ) : (
              <p className="owner-catalog-empty">{t('owner.noFile')}</p>
            )}
          </section>

          <section className="account-form-card owner-edit-card">
            <header>
              <h2>
                {t('owner.galleryImages')} <small>{gallery.length}</small>
              </h2>
              <PickButton
                label={uploading === 'gallery' ? t('owner.uploading') : t('owner.addMoreFiles')}
                accept="image/*"
                multiple
                disabled={Boolean(uploading)}
                onFiles={upload('gallery')}
              />
            </header>
            {gallery.length ? (
              <GalleryOrderList
                items={gallery}
                label={t('owner.dragToReorder')}
                moveEarlierLabel={t('owner.movePhotoEarlier')}
                moveLaterLabel={t('owner.movePhotoLater')}
                onReorder={(reordered) =>
                  reorderProjectGallery(project.id, reordered.map((entry) => entry.id))
                }
                renderItem={(item) => (
                  <div className="gallery-preview-item">
                    <img src={item.url} alt="" loading="lazy" decoding="async" />
                    <FileVisibilityButton
                      visible={Boolean(item.showBeforePurchase)}
                      t={t}
                      onClick={() =>
                        updateProjectFileVisibility(
                          project.id,
                          item.id,
                          !item.showBeforePurchase,
                        )
                      }
                    />
                    <button
                      type="button"
                      className="gallery-preview-remove"
                      aria-label={t('owner.removeFile')}
                      onClick={() => setPending({ kind: 'file', id: item.id, name: item.name })}
                    >
                      ×
                    </button>
                  </div>
                )}
              />
            ) : (
              <p className="owner-catalog-empty">{t('owner.noFile')}</p>
            )}
          </section>

          <section className="account-form-card owner-edit-card">
            <header>
              <h2>
                {t('owner.projectFiles')} <small>{attachments.length}</small>
              </h2>
            </header>
            {attachments.length ? (
              <ul className="upload-file-list">
                {attachments.map((file) => (
                  <li key={file.id} className="upload-file-row">
                    <button
                      type="button"
                      className="upload-file-open"
                      onClick={() => downloadProjectFile(project, file)}
                    >
                      {fileChipLabel(file)}
                    </button>
                    <FileVisibilityButton
                      visible={Boolean(file.showBeforePurchase)}
                      t={t}
                      onClick={() =>
                        updateProjectFileVisibility(
                          project.id,
                          file.id,
                          !file.showBeforePurchase,
                        )
                      }
                    />
                    <button
                      type="button"
                      className="upload-file-delete"
                      aria-label={t('owner.removeFile')}
                      onClick={() =>
                        setPending({ kind: 'file', id: file.id, name: fileChipLabel(file) })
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
            <PickButton
              label={uploading === 'file' ? t('owner.uploading') : t('owner.addFiles')}
              multiple
              disabled={Boolean(uploading)}
              onFiles={upload('file')}
            />
          </section>
        </div>
      </div>

      {pending ? (
        <ModalPortal>
          <div
            className="modal-backdrop confirm-backdrop"
            onClick={() => {
              if (!removing) setPending(null)
            }}
          >
            <div
              className="confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="owner-edit-confirm"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="confirm-icon" aria-hidden="true">
                !
              </span>
              <h2 id="owner-edit-confirm">
                {pending.kind === 'project' ? t('owner.deleteTitle') : t('owner.deleteFileTitle')}
              </h2>
              <p>
                {pending.kind === 'project' ? t('owner.deleteConfirm') : t('owner.deleteFileConfirm')}
                {pending.name ? (
                  <>
                    {' '}
                    <strong>{pending.name}</strong>
                  </>
                ) : null}
              </p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={removing}
                  onClick={() => setPending(null)}
                >
                  {t('owner.dismiss')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={removing}
                  onClick={confirm}
                >
                  {removing ? (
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

export default function OwnerProjectEdit() {
  const { id } = useParams()
  const { isAuthenticated, isOwner, openAuth, projects, ready, t } = useApp()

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
  if (!isOwner) return <Navigate to="/" replace />

  const project = projects.find((item) => item.id === id)
  if (!project) {
    if (!ready) return null
    return <Navigate to={BACK_HREF} replace />
  }
  return <EditView key={project.id} project={project} />
}
