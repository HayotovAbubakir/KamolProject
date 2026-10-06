export function placeMenu(root) {
  if (!root) return false
  const rect = root.getBoundingClientRect()
  const nav = document.querySelector('.navbar')
  const footer = document.querySelector('.footer')
  const navBox = nav?.getBoundingClientRect()
  const navBottom = navBox && navBox.bottom > 0 ? navBox.bottom : 8
  const footerTop = footer?.getBoundingClientRect().top ?? window.innerHeight
  const limitBottom = Math.min(window.innerHeight, footerTop) - 12
  const spaceBelow = limitBottom - rect.bottom
  const spaceAbove = rect.top - navBottom - 8
  const up = spaceBelow < 220 && spaceAbove > spaceBelow
  const space = Math.max(120, Math.floor(up ? spaceAbove : spaceBelow))
  root.style.setProperty('--menu-space', `${space}px`)
  return up
}
