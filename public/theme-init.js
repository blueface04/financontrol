// Aplica el tema guardado antes de pintar, para evitar un destello del tema
// equivocado. Va en un archivo (no inline) para que la CSP no necesite
// permitir scripts en línea.
document.documentElement.setAttribute(
  'data-theme',
  localStorage.getItem('financontrol_theme') === 'light' ? 'light' : 'dark'
)
