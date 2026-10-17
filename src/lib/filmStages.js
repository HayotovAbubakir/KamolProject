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
