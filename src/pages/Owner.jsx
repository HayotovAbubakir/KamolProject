import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import Reveal from '../components/Reveal'
import SelectMenu from '../components/SelectMenu'
import { useApp } from '../context/useApp'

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
    getThread,
    sendChat,
    openChatThread,
    ownerStats,
  } = useApp()

  const [tab, setTab] = useState('overview')
  const [form, setForm] = useState({
    name: '',
    tagline: '',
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
    pdfFile: null,
    zipFile: null,
    cadastreFile: null,
  })
  const [imagePreview, setImagePreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [activeUserId, setActiveUserId] = useState('')
  const [draft, setDraft] = useState('')

  const users = listUsers()
  const resolvedUserId =
    activeUserId && users.some((item) => item.id === activeUserId)
      ? activeUserId
      : users[0]?.id || ''
  const customProjects = useMemo(
    () => projects.filter((item) => item.custom),
    [projects],
  )
  const thread = resolvedUserId ? getThread(resolvedUserId) : []
  const activeUser = users.find((item) => item.id === resolvedUserId)

  useEffect(() => {
    if (resolvedUserId) openChatThread(resolvedUserId)
  }, [resolvedUserId, openChatThread])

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
    tagline: '',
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
    pdfFile: null,
    zipFile: null,
    cadastreFile: null,
  }

  const onAddProject = async (event) => {
    event.preventDefault()
    setBusy(true)
    const result = await addProject(form)
    setBusy(false)
    if (!result.ok) {
      const map = {
        validation: t('owner.projectError'),
        image_size: t('owner.errImage'),
        pdf_size: t('owner.errPdf'),
        zip_size: t('owner.errZip'),
        cadastre_size: t('owner.errCadastre'),
        cadastre_type: t('owner.errCadastreType'),
        pdf_type: t('owner.errPdfType'),
        zip_type: t('owner.errZipType'),
        files: t('owner.errFiles'),
      }
      setFormError(map[result.error] || t('owner.projectError'))
      return
    }
    setFormError('')
    setForm(emptyForm)
    setImagePreview('')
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
            <p className="section-copy">{t('owner.intro')}</p>
          </div>
        </div>
      </Reveal>

      <div className="owner-tabs">
        {[
          ['overview', t('owner.tabOverview')],
          ['projects', t('owner.tabProjects')],
          ['chat', t('owner.tabChat')],
        ].map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={tab === id ? 'is-active' : ''}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <Reveal>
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
        </Reveal>
      ) : null}

      {tab === 'projects' ? (
        <div className="owner-grid owner-grid-wide">
          <Reveal>
            <form className="account-form-card owner-plan-form" onSubmit={onAddProject}>
              <h2>{t('owner.addProject')}</h2>
              <p className="section-copy">{t('owner.addHint')}</p>

              <div className="field-row">
                <label className="field">
                  <span>{t('owner.projectName')}</span>
                  <input
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    required
                  />
                </label>
                <label className="field">
                  <span>{t('owner.tagline')}</span>
                  <input
                    value={form.tagline}
                    onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
                    placeholder={t('owner.taglinePh')}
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
                    options={[
                      { value: 'modern', label: 'Modern' },
                      { value: 'contemporary', label: 'Contemporary' },
                      { value: 'minimal', label: 'Minimal' },
                      { value: 'courtyard', label: 'Courtyard' },
                      { value: 'farmhouse', label: 'Farmhouse' },
                    ]}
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
                    max="5"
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
                <label className="upload-box">
                  <strong>{t('owner.coverImage')}</strong>
                  <small>{t('owner.coverHint')}</small>
                  <input type="file" accept="image/*" onChange={setFile('imageFile')} />
                  {imagePreview ? <img src={imagePreview} alt="" className="upload-preview" /> : null}
                  {form.imageFile ? <em>{form.imageFile.name}</em> : null}
                </label>
                <label className="upload-box">
                  <strong>{t('owner.pdfFile')}</strong>
                  <small>{t('owner.pdfHint')}</small>
                  <input type="file" accept="application/pdf,.pdf" onChange={setFile('pdfFile')} />
                  {form.pdfFile ? <em>{form.pdfFile.name}</em> : null}
                </label>
                <label className="upload-box">
                  <strong>{t('owner.zipFile')}</strong>
                  <small>{t('owner.zipHint')}</small>
                  <input type="file" accept=".zip,application/zip" onChange={setFile('zipFile')} />
                  {form.zipFile ? <em>{form.zipFile.name}</em> : null}
                </label>
              </div>

              {formError ? <p className="form-error">{formError}</p> : null}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? '...' : t('owner.publish')}
              </button>
            </form>
          </Reveal>

          <Reveal delay={1}>
            <div className="account-form-card">
              <h2>{t('owner.myProjects')}</h2>
              {!customProjects.length ? (
                <p className="section-copy">{t('owner.noCustom')}</p>
              ) : (
                <ul className="owner-project-list">
                  {customProjects.map((project) => (
                    <li key={project.id}>
                      <div className="owner-project-meta">
                        {project.coverImage ? (
                          <img src={project.coverImage} alt="" />
                        ) : null}
                        <div>
                          <strong>{project.name}</strong>
                          <small>
                            {project.category === 'interior'
                              ? t('owner.catInterior')
                              : project.category === 'exterior'
                                ? t('owner.catExterior')
                                : t('owner.catTechnical')}
                            {' · '}
                            {project.areaSqm}
                            m² · $
                            {project.price}
                            {project.pdfFileId ? ' · PDF' : ''}
                            {project.zipFileId ? ' · ZIP' : ''}
                            {project.cadastreFileId ? ' · Kadastr' : ''}
                          </small>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => removeProject(project.id)}
                      >
                        {t('owner.delete')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Reveal>
        </div>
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
                  <small>{item.login}</small>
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
  )
}
