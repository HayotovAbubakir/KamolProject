export const FILM_STAGES = [
  {
    id: 'empty',
    className: 'villa-stage-empty',
    light: '/kamol-villa-stage-0-empty-day.png?v=7',
    dark: '/kamol-villa-stage-0-empty.png?v=8',
  },
  {
    id: 'foundation',
    className: 'villa-stage-foundation',
    light: '/kamol-villa-stage-1-foundation-day.png?v=7',
    dark: '/kamol-villa-stage-1-foundation.png?v=8',
  },
  {
    id: 'first-floor',
    className: 'villa-stage-first-floor',
    light: '/kamol-villa-stage-2-first-floor-day.png?v=7',
    dark: '/kamol-villa-stage-2-first-floor-night.jpg?v=9',
  },
  {
    id: 'frame',
    className: 'villa-stage-frame',
    light: '/kamol-villa-stage-2-frame-day.png?v=7',
    dark: '/kamol-villa-stage-2-frame.png?v=8',
  },
  {
    id: 'shell',
    className: 'villa-stage-shell',
    light: '/kamol-villa-stage-3-shell-day.png?v=7',
    dark: '/kamol-villa-stage-3-shell.png?v=8',
  },
  {
    id: 'complete',
    className: 'villa-stage-complete',
    light: '/kamol-modern-villa-day.png?v=7',
    dark: '/kamol-modern-villa.png?v=8',
  },
]

export function filmStageSrc(stage, theme) {
  return theme === 'dark' ? stage.dark : stage.light
}

function preloadImage(src) {
  return new Promise((resolve) => {
    const img = new Image()
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(finish, finish)
      else finish()
    }
    img.onerror = finish
    img.src = src
    if (img.complete) {
      if (img.naturalWidth && typeof img.decode === 'function') img.decode().then(finish, finish)
      else finish()
    }
  })
}

export function preloadFilmStages(theme = 'light') {
  const ready = Promise.all(FILM_STAGES.map((stage) => preloadImage(filmStageSrc(stage, theme))))
  const timeout = new Promise((resolve) => {
    window.setTimeout(resolve, 20000)
  })
  return Promise.race([ready, timeout])
}
