import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import PlanCard from '../components/PlanCard'
import ProjectVisual from '../components/ProjectVisual'
import SelectMenu from '../components/SelectMenu'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'
import { requiresUzbekPhone } from '../lib/countries'
import { filterProjectsBySearch } from '../lib/projectSearch'
import { HOUSE_STYLES, styleLabel } from '../lib/styles'
import PhoneField from '../components/PhoneField'

const PLAN_RATES = {
  interior: { basic: 12, optimal: 16, premium: 20 },
  exterior: { basic: 6, optimal: 8, premium: 10 },
}

const uiCopy = {
  uz: {
    search: 'Nomi, uslub, m² yoki xona soni…',
    style: 'Uslub',
    all: 'Barchasi',
    interior: 'Interyer',
    exterior: 'Eksteryer',
    technical: 'Texnik loyiha',
    newOrder: 'Yangi loyiha buyurtma qilish',
    found: 'ta loyiha topildi',
    empty: 'Bu tanlovga mos loyiha topilmadi',
    emptyEyebrow: 'Qidiruv natijasi',
    emptyDescription: 'Uslub yoki maydon filtrlarini o‘zgartirib ko‘ring — sizga mos loyiha shu yerda bo‘lishi mumkin.',
    emptyAction: 'Filtrlarni tozalash',
    tariffs: 'Xizmat tariflari',
    tariffCopy: 'Maydoningiz va maqsadingizga mos paketni tanlang. Narxlar 1 m² uchun.',
    popular: 'Eng ko‘p tanlanadi',
    perMeter: '/ m²',
    choose: 'Tarifni tanlash',
    orderTitle: 'Shaxsiy loyiha buyurtmasi',
    orderCopy: 'Yo‘nalish, tarif va maydonni belgilang. Buyurtma egasiga yuboriladi.',
    service: 'Xizmat turi',
    plan: 'Tarif',
    area: 'Maydon',
    name: 'Ismingiz',
    phone: 'Telefon raqami',
    brief: 'Loyiha haqida qisqacha',
    briefPlaceholder: 'Uslub, xonalar, istaklaringiz...',
    estimate: 'Taxminiy loyiha narxi',
    send: 'Buyurtma yuborish',
    close: 'Yopish',
    basic: 'Start',
    optimal: 'Optimal',
    premium: 'Premium',
    technicalPlan: 'Texnik',
    technicalTitle: 'Texnik loyiha tayyor holda sotilmaydi',
    technicalCopy: 'Texnik loyihada tarif tanlanmaydi. Qavat rejalari, kesim, fasad va ishchi chizmalar buyurtma asosida chiziladi. Narx avval bog‘langandan so‘ng aytiladi.',
    technicalOrder: 'Bog‘lanish',
    technicalPriceNote: 'Narx bog‘langandan so‘ng aytiladi',
    tariffCopyTechnical: 'Texnik loyihada paket va m² narxi yo‘q. Avval bog‘laning — shart va narx keyin aytiladi.',
    interiorFeatures: [
      ['Rejalashtirish yechimi', 'Moodboard va uslub yo‘nalishi', 'Mebel joylashuvi', '1 ta tuzatish'],
      ['Start paketidagi hamma narsa', 'Fotorealistik 3D vizualizatsiya', 'Material va ranglar palitrasi', '2 ta tuzatish'],
      ['Optimal paketidagi hamma narsa', 'To‘liq ishchi chizmalar', 'Mebel va material spetsifikatsiyasi', 'Mualliflik konsultatsiyasi'],
    ],
    exteriorFeatures: [
      ['Fasad konsepsiyasi', 'Rang va material yechimi', 'Old fasad vizualizatsiyasi', '1 ta tuzatish'],
      ['Start paketidagi hamma narsa', '4 tomondan 3D vizualizatsiya', 'Tungi yoritish ssenariysi', '2 ta tuzatish'],
      ['Optimal paketidagi hamma narsa', 'Fasad ishchi chizmalari', 'Materiallar spetsifikatsiyasi', 'Landshaft bilan uyg‘unlashtirish'],
    ],
    technicalFeatures: ['Qavat rejalari', 'Kesim va fasadlar', 'Tom va konstruksiya', 'Ishchi chizmalar to‘plami'],
  },
  ru: {
    search: 'Название, стиль, м² или число комнат…',
    style: 'Стиль',
    all: 'Все',
    interior: 'Интерьер',
    exterior: 'Экстерьер',
    technical: 'Технический проект',
    newOrder: 'Заказать новый проект',
    found: 'проектов найдено',
    empty: 'Подходящих проектов не найдено',
    emptyEyebrow: 'Результаты поиска',
    emptyDescription: 'Попробуйте изменить стиль или площадь — подходящий проект может быть совсем рядом.',
    emptyAction: 'Сбросить фильтры',
    tariffs: 'Тарифы услуг',
    tariffCopy: 'Выберите пакет под площадь и задачу. Цены указаны за 1 м².',
    popular: 'Популярный выбор',
    perMeter: '/ м²',
    choose: 'Выбрать тариф',
    orderTitle: 'Индивидуальный заказ',
    orderCopy: 'Выберите направление, тариф и площадь. Заказ будет отправлен владельцу.',
    service: 'Тип услуги',
    plan: 'Тариф',
    area: 'Площадь',
    name: 'Ваше имя',
    phone: 'Номер телефона',
    brief: 'Кратко о проекте',
    briefPlaceholder: 'Стиль, помещения и пожелания...',
    estimate: 'Ориентировочная стоимость',
    send: 'Отправить заказ',
    close: 'Закрыть',
    basic: 'Start',
    optimal: 'Optimal',
    premium: 'Premium',
    technicalPlan: 'Технический',
    technicalTitle: 'Технический проект только под заказ',
    technicalCopy: 'В техническом проекте тариф не выбирается. Планы, разрезы, фасады и чертежи готовим под заказ. Цену сообщаем после связи.',
    technicalOrder: 'Связаться',
    technicalPriceNote: 'Цену сообщаем после связи',
    tariffCopyTechnical: 'Для технического проекта нет пакетов и цены за м². Сначала свяжитесь — условия и стоимость обсудим после.',
    interiorFeatures: [
      ['Планировочное решение', 'Moodboard и направление стиля', 'Расстановка мебели', '1 корректировка'],
      ['Всё из пакета Start', 'Фотореалистичная 3D-визуализация', 'Палитра материалов и цветов', '2 корректировки'],
      ['Всё из пакета Optimal', 'Полный комплект рабочих чертежей', 'Спецификация мебели и материалов', 'Авторская консультация'],
    ],
    exteriorFeatures: [
      ['Концепция фасада', 'Цветовое и материальное решение', 'Визуализация главного фасада', '1 корректировка'],
      ['Всё из пакета Start', '3D-визуализация с четырёх сторон', 'Сценарий ночного освещения', '2 корректировки'],
      ['Всё из пакета Optimal', 'Рабочие чертежи фасада', 'Спецификация материалов', 'Интеграция с ландшафтом'],
    ],
    technicalFeatures: ['Планы этажей', 'Разрезы и фасады', 'Кровля и конструкции', 'Комплект рабочих чертежей'],
  },
  en: {
    search: 'Name, style, m² or bedrooms…',
    style: 'Style',
    all: 'All',
    interior: 'Interior',
    exterior: 'Exterior',
    technical: 'Technical design',
    newOrder: 'Order a new project',
    found: 'projects found',
    empty: 'No projects match this selection',
    emptyEyebrow: 'Search results',
    emptyDescription: 'Try adjusting the style or area filters — the right project may be just one step away.',
    emptyAction: 'Clear filters',
    tariffs: 'Service pricing',
    tariffCopy: 'Choose a package for your space and goals. Prices are per 1 m².',
    popular: 'Most popular',
    perMeter: '/ m²',
    choose: 'Choose package',
    orderTitle: 'Custom project request',
    orderCopy: 'Choose a service, package, and area. The request will be sent to the owner.',
    service: 'Service type',
    plan: 'Package',
    area: 'Area',
    name: 'Your name',
    phone: 'Phone number',
    brief: 'Project brief',
    briefPlaceholder: 'Style, rooms, and your preferences...',
    estimate: 'Estimated design fee',
    send: 'Send request',
    close: 'Close',
    basic: 'Start',
    optimal: 'Optimal',
    premium: 'Premium',
    technicalPlan: 'Technical',
    technicalTitle: 'Technical design is made to order',
    technicalCopy: 'No package is chosen for a technical project. Floor plans, sections, facades, and drawings are made to order. Price is given after you get in touch.',
    technicalOrder: 'Contact us',
    technicalPriceNote: 'Price is given after contact',
    tariffCopyTechnical: 'Technical design has no packages or per-m² price. Contact us first — terms and cost come after.',
    interiorFeatures: [
      ['Space-planning solution', 'Moodboard and style direction', 'Furniture layout', '1 revision'],
      ['Everything in Start', 'Photorealistic 3D visualization', 'Material and color palette', '2 revisions'],
      ['Everything in Optimal', 'Complete working drawings', 'Furniture and material schedule', 'Designer consultation'],
    ],
    exteriorFeatures: [
      ['Facade concept', 'Color and material direction', 'Front-facade visualization', '1 revision'],
      ['Everything in Start', 'Four-sided 3D visualization', 'Night lighting concept', '2 revisions'],
      ['Everything in Optimal', 'Facade working drawings', 'Material specification', 'Landscape integration'],
    ],
    technicalFeatures: ['Floor plans', 'Sections and facades', 'Roof and structure', 'Full working-drawing set'],
  },
}

const categoryKeys = ['all', 'interior', 'exterior', 'technical']

export default function Projects() {
  const {
    projects,
    locale,
    t,
    addToCart,
    toggleSaved,
    savedIds,
    submitOrder,
    user,
    downloadProjectFile,
    hasPurchased,
    ready,
    isOwner,
    isAuthenticated,
  } = useApp()
  const pageCopy = getPageContent(locale, 'projects')
  const copy = uiCopy[locale] || uiCopy.uz
  const navigate = useNavigate()
  const contactTo = isOwner ? '/owner?tab=chat' : isAuthenticated ? '/messages' : '/contact'
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedOrder = searchParams.get('order')
  const requestedCategory = searchParams.get('category')
  const validServices = ['interior', 'exterior', 'technical']
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(() => (
    validServices.includes(requestedCategory) ? requestedCategory : 'all'
  ))
  const [beds, setBeds] = useState('all')
  const [areaBand, setAreaBand] = useState('all')
  const [stories, setStories] = useState('all')
  const [style, setStyle] = useState('all')
  const [service, setService] = useState(() => (
    validServices.includes(requestedCategory) ? requestedCategory : (
      validServices.includes(requestedOrder) ? requestedOrder : 'interior'
    )
  ))
  const [orderOpen, setOrderOpen] = useState(() => (
    Boolean(requestedOrder) && requestedOrder !== 'technical' && validServices.includes(requestedOrder) && !isOwner
  ))
  const [orderService, setOrderService] = useState(() => (
    validServices.includes(requestedOrder) ? requestedOrder : 'interior'
  ))
  const [orderPlan, setOrderPlan] = useState('basic')
  const [area, setArea] = useState('100')
  const [orderName, setOrderName] = useState('')
  const [orderPhone, setOrderPhone] = useState('')
  const [orderBrief, setOrderBrief] = useState('')
  const [orderError, setOrderError] = useState('')
  const [orderSuccess, setOrderSuccess] = useState(false)

  const catalogProjects = useMemo(
    () => projects.filter((project) => project.category !== 'technical'),
    [projects],
  )

  const storyOptions = useMemo(() => {
    const values = new Set([1, 2, 3])
    catalogProjects.forEach((project) => {
      const value = Number(project.stories)
      if (Number.isFinite(value) && value > 0) values.add(value)
    })
    return [...values].sort((a, b) => a - b).map((value) => ({ value: String(value), label: String(value) }))
  }, [catalogProjects])

  const filteredProjects = useMemo(() => {
    const byFilters = catalogProjects.filter((project) => {
      const matchesCategory = category === 'all' || project.category === category
      const matchesStyle = style === 'all' || project.style === style
      const matchesBeds =
        beds === 'all'
        || (beds === '5+' ? Number(project.bedrooms || 0) >= 5 : Number(project.bedrooms || 0) === Number(beds))
      const matchesStories =
        stories === 'all' || Number(project.stories || 0) === Number(stories)
      const sqm = Number(project.areaSqm || 0)
      const matchesArea =
        areaBand === 'all'
        || (areaBand === '0-150' && sqm > 0 && sqm <= 150)
        || (areaBand === '150-250' && sqm > 150 && sqm <= 250)
        || (areaBand === '250-400' && sqm > 250 && sqm <= 400)
        || (areaBand === '400+' && sqm > 400)
      return matchesCategory && matchesStyle && matchesBeds && matchesStories && matchesArea
    })
    return filterProjectsBySearch(byFilters, query, locale, copy)
  }, [areaBand, beds, category, catalogProjects, copy, locale, query, stories, style])

  useEffect(() => {
    if (!orderOpen) return undefined
    document.body.classList.add('modal-open')
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOrderOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [orderOpen])

  const plans = useMemo(() => {
    if (service === 'technical') {
      return [{
        id: 'technical',
        name: copy.technicalPlan,
        price: null,
        features: copy.technicalFeatures,
      }]
    }

    const features = service === 'interior'
      ? copy.interiorFeatures
      : copy.exteriorFeatures

    const rates = PLAN_RATES[service] || PLAN_RATES.exterior

    return [
      { id: 'basic', name: copy.basic, price: rates.basic, features: features[0] },
      { id: 'optimal', name: copy.optimal, price: rates.optimal, features: features[1], popular: true },
      { id: 'premium', name: copy.premium, price: rates.premium, features: features[2] },
    ]
  }, [copy, service])

  const orderRates = PLAN_RATES[orderService] || PLAN_RATES.exterior
  const orderPlans = orderService === 'technical'
    ? [{ id: 'technical', name: copy.technicalPlan, price: 0 }]
    : [
        { id: 'basic', name: copy.basic, price: orderRates.basic },
        { id: 'optimal', name: copy.optimal, price: orderRates.optimal },
        { id: 'premium', name: copy.premium, price: orderRates.premium },
      ]
  const selectedOrderPlan = orderPlans.find((plan) => plan.id === orderPlan) || orderPlans[0]
  const estimatedPrice = Math.max(0, Number(area) || 0) * selectedOrderPlan.price

  const selectCategory = (nextCategory) => {
    setCategory(nextCategory)
    if (nextCategory !== 'all') setService(nextCategory)
  }

  const clearFilters = () => {
    setQuery('')
    setCategory('all')
    setStyle('all')
    setBeds('all')
    setStories('all')
    setAreaBand('all')
  }

  const openOrder = (nextService = 'interior', nextPlan = 'basic') => {
    if (isOwner) {
      navigate('/owner?tab=projects')
      return
    }
    if (nextService === 'technical') {
      navigate(contactTo)
      return
    }
    setOrderService(nextService)
    setOrderPlan(nextPlan)
    setOrderError('')
    setOrderSuccess(false)
    setOrderName(user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '')
    setOrderPhone(user?.phone || '')
    setOrderOpen(true)
  }

  const technicalOnly = category === 'technical'

  useEffect(() => {
    if (requestedOrder !== 'technical') return
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('order')
      next.set('category', 'technical')
      return next
    }, { replace: true })
    navigate(contactTo, { replace: true })
  }, [contactTo, navigate, requestedOrder, setSearchParams])

  return (
    <div className="projects-page">
      <Reveal variant="blur">
        <div className="projects-title-row">
          <h1>{pageCopy.title}</h1>
          {isOwner ? (
            <Link to="/owner?tab=projects" className="btn btn-primary">
              {t('owner.tabProjects')}
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => (technicalOnly ? navigate(contactTo) : openOrder('interior'))}
            >
              <span>＋</span>{technicalOnly ? copy.technicalOrder : copy.newOrder}
            </button>
          )}
        </div>
      </Reveal>

      <Reveal variant="up" delay={1}>
        <div className={`project-discovery ${technicalOnly ? 'is-order-only' : ''}`}>
          {technicalOnly ? null : (
            <label className="project-search">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.7" />
                <path d="m16.5 16.5 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copy.search}
              />
            </label>
          )}

          <div className="project-filters" aria-label="Project categories">
            {categoryKeys.map((key) => (
              <button
                type="button"
                key={key}
                className={category === key ? 'is-active' : ''}
                onClick={() => selectCategory(key)}
              >
                {copy[key]}
              </button>
            ))}
          </div>
        </div>

        {technicalOnly ? null : (
          <>
            <div className="plan-filter-bar">
              <label>
                <span>{copy.style}</span>
                <SelectMenu
                  aria-label={copy.style}
                  value={style}
                  onChange={setStyle}
                  options={[
                    { value: 'all', label: copy.all },
                    ...HOUSE_STYLES.map((item) => ({
                      value: item.id,
                      label: styleLabel(item.id),
                    })),
                  ]}
                />
              </label>
              <label>
                <span>{t('plan.beds')}</span>
                <SelectMenu
                  aria-label={t('plan.beds')}
                  value={beds}
                  onChange={setBeds}
                  options={[
                    { value: 'all', label: copy.all },
                    { value: '1', label: '1' },
                    { value: '2', label: '2' },
                    { value: '3', label: '3' },
                    { value: '4', label: '4' },
                    { value: '5+', label: '5+' },
                  ]}
                />
              </label>
              <label>
                <span>{t('plan.stories')}</span>
                <SelectMenu
                  aria-label={t('plan.stories')}
                  value={stories}
                  onChange={setStories}
                  options={[{ value: 'all', label: copy.all }, ...storyOptions]}
                />
              </label>
              <label>
                <span>{t('plan.area')}</span>
                <SelectMenu
                  aria-label={t('plan.area')}
                  value={areaBand}
                  onChange={setAreaBand}
                  options={[
                    { value: 'all', label: copy.all },
                    { value: '0-150', label: '≤ 150 m²' },
                    { value: '150-250', label: '150–250 m²' },
                    { value: '250-400', label: '250–400 m²' },
                    { value: '400+', label: '400+ m²' },
                  ]}
                />
              </label>
            </div>

            {catalogProjects.length ? (
              <p className="project-result-count">
                <strong>{filteredProjects.length}</strong> {copy.found}
              </p>
            ) : null}
          </>
        )}
      </Reveal>

      {technicalOnly ? (
        <Reveal>
          <div className="technical-order-panel">
            <span className="section-kicker">{copy.technical}</span>
            <h2>{copy.technicalTitle}</h2>
            <p>{copy.technicalCopy}</p>
            <ul>
              {copy.technicalFeatures.map((feature) => (
                <li key={feature}>
                  <span>✓</span>
                  {feature}
                </li>
              ))}
            </ul>
            <Link to={contactTo} className="btn btn-primary">
              {copy.technicalOrder}
            </Link>
          </div>
        </Reveal>
      ) : !ready ? (
        <div className="plan-grid is-loading" aria-busy="true" aria-label={t('projects.loading')}>
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="plan-card-skeleton" />
          ))}
        </div>
      ) : filteredProjects.length ? (
        <div className="plan-grid">
          {filteredProjects.map((project) => (
            <PlanCard
              key={project.id}
              project={project}
              locale={locale}
              t={t}
              copy={copy}
              saved={savedIds.includes(project.id)}
              purchased={hasPurchased(project.id)}
              isOwner={isOwner}
              onAddCart={() =>
                addToCart({
                  id: project.id,
                  name: project.name,
                  price: project.price || 1800,
                  quantity: 1,
                  tone: project.tone,
                  coverImage: project.coverImage || '',
                })
              }
              onToggleSave={() => toggleSaved(project.id)}
              onDownloadFile={(file) => downloadProjectFile(project, file)}
            />
          ))}
        </div>
      ) : catalogProjects.length === 0 ? (
        <div className="plan-grid">
          {['teal', 'blue', 'ember'].map((tone) => (
            <article key={tone} className="plan-card plan-card-soon">
              <div className="plan-card-media">
                <ProjectVisual tone={tone} />
                <span className="project-slide-soon">{t('home.slideSoon')}</span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="project-empty-state" aria-labelledby="project-empty-title">
          <div className="project-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 48 48" fill="none">
              <circle cx="21.5" cy="21.5" r="11.5" />
              <path d="m30 30 8 8M18 21h7" />
              <path className="project-empty-spark" d="m35 8 1.4 3.6L40 13l-3.6 1.4L35 18l-1.4-3.6L30 13l3.6-1.4L35 8Z" />
            </svg>
          </div>
          <div className="project-empty-copy">
            <span className="project-empty-eyebrow">{copy.emptyEyebrow}</span>
            <h2 id="project-empty-title">{copy.empty}</h2>
            <p>{copy.emptyDescription}</p>
          </div>
          <button type="button" className="project-empty-reset" onClick={clearFilters}>
            {copy.emptyAction}
            <span aria-hidden="true">↗</span>
          </button>
        </section>
      )}

      <section className="pricing-section">
        <Reveal>
          <div className="pricing-head">
            <div>
              <span className="section-kicker">{copy.tariffs}</span>
              <h2>{copy.tariffs}</h2>
              <p>{service === 'technical' ? copy.tariffCopyTechnical : copy.tariffCopy}</p>
            </div>
            <div className="service-tabs">
              {['interior', 'exterior', 'technical'].map((key) => (
                <button
                  type="button"
                  key={key}
                  className={service === key ? 'is-active' : ''}
                  onClick={() => setService(key)}
                >
                  {copy[key]}
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <div className={`pricing-grid ${service === 'technical' ? 'is-single' : ''}`}>
          {plans.map((plan, index) => (
            <Reveal key={`${service}-${plan.id}`} delay={index + 1}>
              <article className={`pricing-card ${plan.popular ? 'is-popular' : ''}`}>
                {plan.popular ? <span className="pricing-popular">{copy.popular}</span> : null}
                <div className="pricing-card-top">
                  <span>{copy[service]}</span>
                  <h3>{plan.name}</h3>
                  {plan.price == null ? (
                    <div className="pricing-price is-quote">
                      <strong>{copy.technicalPriceNote}</strong>
                    </div>
                  ) : (
                    <div className="pricing-price">
                      <strong>${plan.price}</strong>
                      <small>{copy.perMeter}</small>
                    </div>
                  )}
                </div>
                <ul>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <span>✓</span>{feature}
                    </li>
                  ))}
                </ul>
                {plan.price == null ? (
                  <Link to={contactTo} className="btn btn-block btn-primary">
                    {copy.technicalOrder}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={`btn btn-block ${plan.popular ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => openOrder(service, plan.id)}
                  >
                    {copy.choose}
                  </button>
                )}
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {orderOpen
        ? createPortal(
          <div
            className="project-order-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setOrderOpen(false)
            }}
          >
            <div className="project-order-modal" role="dialog" aria-modal="true" aria-labelledby="order-title">
              <button
                type="button"
                className="modal-close"
                onClick={() => setOrderOpen(false)}
                aria-label={copy.close}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
              <span className="section-kicker">Kamol Project</span>
              <h2 id="order-title">{copy.orderTitle}</h2>
              <p>{t('projects.orderCopyLive')}</p>

              <form
                className="project-order-form"
                onSubmit={async (event) => {
                  event.preventDefault()
                  const result = await submitOrder({
                    service: orderService,
                    plan: selectedOrderPlan.id,
                    serviceLabel: copy[orderService],
                    planLabel: selectedOrderPlan.name,
                    pricePerMeter: selectedOrderPlan.price,
                    area,
                    name: orderName,
                    phone: orderPhone,
                    brief: orderBrief,
                  })
                  if (!result.ok) {
                    setOrderSuccess(false)
                    setOrderError(result.error === 'auth' ? t('toast.needAuth') : result.error === 'phone' ? t('auth.errorPhone') : t('auth.errorValidation'))
                    return
                  }
                  setOrderError('')
                  setOrderSuccess(true)
                  setOrderBrief('')
                  window.setTimeout(() => setOrderOpen(false), 900)
                }}
              >
                <div className="field-row">
                  <label className="field">
                    <span>{copy.service}</span>
                    <SelectMenu
                      aria-label={copy.service}
                      value={orderService}
                      onChange={(nextService) => {
                        setOrderService(nextService)
                        setOrderPlan('basic')
                      }}
                      options={[
                        { value: 'interior', label: copy.interior },
                        { value: 'exterior', label: copy.exterior },
                      ]}
                    />
                  </label>
                  <label className="field">
                    <span>{copy.plan}</span>
                    <SelectMenu
                      aria-label={copy.plan}
                      value={selectedOrderPlan.id}
                      onChange={setOrderPlan}
                      options={orderPlans.map((plan) => ({
                        value: plan.id,
                        label: `${plan.name} — $${plan.price}${copy.perMeter}`,
                      }))}
                    />
                  </label>
                </div>
                <div className="field-row">
                  <label className="field">
                    <span>{copy.area} (m²)</span>
                    <input
                      type="number"
                      min="1"
                      value={area}
                      onChange={(event) => setArea(event.target.value)}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>{copy.name}</span>
                    <input
                      type="text"
                      placeholder={copy.name}
                      value={orderName}
                      onChange={(event) => setOrderName(event.target.value)}
                      required
                    />
                  </label>
                </div>
                <label className="field">
                  <span>
                    {requiresUzbekPhone(user?.country, user?.phone)
                      ? copy.phone
                      : t('auth.phoneOptional')}
                  </span>
                  <PhoneField
                    value={orderPhone}
                    required={requiresUzbekPhone(user?.country, user?.phone)}
                    defaultCountryId={user?.country || 'UZ'}
                    onChange={setOrderPhone}
                  />
                </label>
                <label className="field">
                  <span>{copy.brief}</span>
                  <textarea
                    placeholder={copy.briefPlaceholder}
                    value={orderBrief}
                    onChange={(event) => setOrderBrief(event.target.value)}
                  />
                </label>

                <div className="order-estimate">
                  <span>{copy.estimate}</span>
                  <strong>${estimatedPrice.toLocaleString()}</strong>
                </div>

                {orderError ? <p className="form-error">{orderError}</p> : null}
                {orderSuccess ? <p className="form-success">{t('projects.orderOk')}</p> : null}

                <button type="submit" className="btn btn-primary btn-block">
                  {copy.send}
                </button>
              </form>
            </div>
          </div>,
          document.body,
        )
        : null}
    </div>
  )
}
