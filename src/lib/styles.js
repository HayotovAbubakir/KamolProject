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
  { id: 'neoclassical', labels: { uz: 'Neoklassik', ru: 'Неоклассика', en: 'Neoclassical' }, hints: {}, aliases: ['neoclassical', 'neoklassik', 'neoklassika'] },
  { id: 'classic', labels: { uz: 'Klassik', ru: 'Классический', en: 'Classic' }, hints: {}, aliases: ['classic', 'klassik', 'klassika'] },
  { id: 'scandinavian', labels: { uz: 'Skandinaviya', ru: 'Скандинавский', en: 'Scandinavian' }, hints: {}, aliases: ['scandinavian', 'scandi', 'skandinaviya'] },
  { id: 'mediterranean', labels: { uz: 'O‘rta yer dengizi', ru: 'Средиземноморский', en: 'Mediterranean' }, hints: {}, aliases: ['mediterranean', 'mediterran', 'o‘rta yer'] },
  { id: 'industrial', labels: { uz: 'Industrial', ru: 'Индустриальный', en: 'Industrial' }, hints: {}, aliases: ['industrial', 'industrial', 'loft'] },
  { id: 'japanese', labels: { uz: 'Yaponcha', ru: 'Японский', en: 'Japanese' }, hints: {}, aliases: ['japanese', 'yapon', 'japan'] },
  { id: 'art-deco', labels: { uz: 'Art-deko', ru: 'Арт-деко', en: 'Art Deco' }, hints: {}, aliases: ['art deco', 'art-deco', 'artdeco'] },
  { id: 'brutalist', labels: { uz: 'Brutalizm', ru: 'Брутализм', en: 'Brutalist' }, hints: {}, aliases: ['brutalist', 'brutalizm', 'brutalism'] },
  { id: 'traditional', labels: { uz: 'An’anaviy', ru: 'Традиционный', en: 'Traditional' }, hints: {}, aliases: ['traditional', 'an’anaviy', 'traditsion'] },
  { id: 'chalet', labels: { uz: 'Chalet', ru: 'Шале', en: 'Chalet' }, hints: {}, aliases: ['chalet', 'shale', 'шале'] },
  { id: 'a-frame', labels: { uz: 'A-frame', ru: 'А-фрейм', en: 'A-frame' }, hints: {}, aliases: ['a-frame', 'aframe', 'a frame'] },
  { id: 'colonial', labels: { uz: 'Kolonial', ru: 'Колониальный', en: 'Colonial' }, hints: {}, aliases: ['colonial', 'kolonial', 'kolonialnyy'] },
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
