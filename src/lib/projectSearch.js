import { styleSearchText } from './styles'

const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ғ: 'g', қ: 'q', ҳ: 'h', ў: 'o',
}

export function foldText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/o'+/gi, 'o')
    .replace(/g'+/gi, 'g')
    .replace(/[ўЎ]/g, 'o')
    .replace(/[ғҒ]/g, 'g')
    .replace(/[қҚ]/g, 'q')
    .replace(/[ҳҲ]/g, 'h')
    .split('')
    .map((ch) => {
      const lower = ch.toLowerCase()
      return Object.prototype.hasOwnProperty.call(CYR, lower) ? CYR[lower] : lower
    })
    .join('')
    .replace(/m[²2]/g, ' m2 ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function searchTokens(query) {
  return foldText(query).split(' ').filter(Boolean)
}

function haystackFor(project, locale, copy) {
  const desc = project.description || {}
  const tag = project.tagline || {}
  const parts = [
    project.name,
    desc[locale], desc.uz, desc.ru, desc.en,
    tag[locale], tag.uz, tag.ru, tag.en,
    project.category,
    copy?.[project.category],
    copy?.interior, copy?.exterior,
    styleSearchText(project.style),
    project.areaSqm ? `${project.areaSqm} m2 kvadrat metr maydon ploshchad area` : '',
    project.bedrooms != null ? `${project.bedrooms} yotoxona yotoq xona bedroom spalni beds` : '',
    project.bathrooms != null ? `${project.bathrooms} sanuzel vannaya bathroom baths` : '',
    project.stories != null ? `${project.stories} qavat etaj stories floors` : '',
    project.garageCars != null ? `${project.garageCars} garaj mashina garage cars` : '',
    project.price ? `${project.price} narx price dollar` : '',
    project.widthM && project.depthM ? `${project.widthM}x${project.depthM} olcham size` : '',
  ]
  return foldText(parts.filter(Boolean).join(' '))
}

function tokenHits(haystack, token) {
  if (!token) return false
  if (haystack.includes(token)) return true
  if (token.length >= 4) {
    return haystack.split(' ').some((word) => word.startsWith(token) || token.startsWith(word) && word.length >= 4)
  }
  return false
}

export function projectSearchScore(project, tokens, locale, copy) {
  if (!tokens.length) return 1
  const haystack = haystackFor(project, locale, copy)
  const name = foldText(project.name)
  let score = 0
  for (const token of tokens) {
    if (!tokenHits(haystack, token)) return 0
    if (name.includes(token)) score += 8
    else score += 2
  }
  const joined = tokens.join(' ')
  if (joined && name.includes(joined)) score += 12
  return score
}

export function filterProjectsBySearch(projects, query, locale, copy) {
  const tokens = searchTokens(query)
  if (!tokens.length) return projects
  return projects
    .map((project) => ({ project, score: projectSearchScore(project, tokens, locale, copy) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.project)
}
