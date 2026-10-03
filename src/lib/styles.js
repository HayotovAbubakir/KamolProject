export const HOUSE_STYLES = [
  {
    id: 'modern',
    labels: {
      uz: 'Zamonaviy',
      ru: 'Современный',
      en: 'Modern',
    },
    hints: {
      uz: 'Toza chiziqlar, katta oynalar, tekis tom. Oq-kulrang, shisha va beton.',
      ru: 'Чистые линии, большие окна, плоская крыша. Стекло, бетон, серый и белый.',
      en: 'Clean lines, large glass, flat roof. White, grey, concrete.',
    },
    aliases: [
      'modern', 'zamonaviy', 'sovremennyy', 'sovremen', 'haytek', 'hi tech', 'hitech',
      'shisha', 'tekis tom', 'flat roof', 'glass', 'minimal glass',
    ],
  },
  {
    id: 'contemporary',
    labels: {
      uz: 'Hozirgi uslub',
      ru: 'Контемпорари',
      en: 'Contemporary',
    },
    hints: {
      uz: 'Bugungi moda: aralash material, erkin shakl. Zamonaviydan farqi — qoida kamroq.',
      ru: 'Актуальный вкус: смешанные материалы и свободная форма. Меньше правил, чем у modern.',
      en: 'Current taste: mixed materials and free form. Fewer rules than classic modern.',
    },
    aliases: [
      'contemporary', 'contemp', 'hozirgi', 'bugungi', 'aktual', 'kontemporari',
      'aralash', 'mixed',
    ],
  },
  {
    id: 'minimal',
    labels: {
      uz: 'Minimal',
      ru: 'Минимализм',
      en: 'Minimal',
    },
    hints: {
      uz: 'Kam bezak, keng ochiq joy, oddiy shakllar. Ko‘p narsa yashirin, vizual tinch.',
      ru: 'Мало декора, много воздуха, простые формы. Спокойный визуал.',
      en: 'Little decoration, open space, simple shapes. Calm and uncluttered.',
    },
    aliases: [
      'minimal', 'minimalizm', 'minimalism', 'sodda', 'oddiy', 'kam bezak',
      'scandi', 'skandi', 'white box',
    ],
  },
  {
    id: 'courtyard',
    labels: {
      uz: 'Hovlili uy',
      ru: 'С внутренним двором',
      en: 'Courtyard',
    },
    hints: {
      uz: 'Xonalar ichki hovli atrofida. Yopiq hovli, patio, oila uchun ochiq markaz.',
      ru: 'Комнаты вокруг внутреннего двора. Патио в центре дома.',
      en: 'Rooms around an inner courtyard or patio at the center of the house.',
    },
    aliases: [
      'courtyard', 'hovli', 'hovlili', 'ichki hovli', 'patio', 'dvor', 'yard',
      'atrium', 'ichkari hovli',
    ],
  },
  {
    id: 'farmhouse',
    labels: {
      uz: 'Qishloq uyi',
      ru: 'Фермерский / кантри',
      en: 'Farmhouse',
    },
    hints: {
      uz: 'Issiq, oddiy, yog‘och va tosh. Qishloq yoki ferma uyi hissi.',
      ru: 'Тёплый деревенский дом: дерево, камень, простые детали.',
      en: 'Warm rural house: wood, stone, simple details.',
    },
    aliases: [
      'farmhouse', 'ferma', 'fermer', 'qishloq', 'country', 'rustic', 'kantri',
      'yogoch', 'derevenskiy', 'cottage',
    ],
  },
]

export function styleById(id) {
  return HOUSE_STYLES.find((item) => item.id === id) || null
}

export function styleLabel(id) {
  const item = styleById(id)
  if (!item) return id || ''
  return item.labels.en || item.id
}

export function styleOptions() {
  return HOUSE_STYLES.map((item) => ({
    value: item.id,
    label: item.labels.en || item.id,
  }))
}

export function styleSearchText(id) {
  const item = styleById(id)
  if (!item) return String(id || '')
  return [
    item.id,
    ...Object.values(item.labels),
    ...Object.values(item.hints),
    ...item.aliases,
  ].join(' ')
}
