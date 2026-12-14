import { useEffect } from 'react'
import { ADSENSE_CLIENT, ADSENSE_SLOT } from '../lib/ads'

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

/**
 * Un único espacio publicitario, al final del contenido y antes del pie.
 * No es emergente, no tapa nada y no aparece entre los datos: quien usa la
 * app lo ve solo si baja hasta el final. Si Google no tiene un anuncio para
 * mostrar, el espacio desaparece.
 */
export function AdSlot() {
  const enabled = Boolean(ADSENSE_SLOT) && !import.meta.env.DEV

  useEffect(() => {
    if (!enabled) return
    try {
      ;(window.adsbygoogle = window.adsbygoogle ?? []).push({})
    } catch {
      // El bloqueador de anuncios o un segundo montaje en desarrollo: no pasa nada.
    }
  }, [enabled])

  // En local se muestra el hueco, para ver dónde queda sin cargar anuncios reales.
  if (import.meta.env.DEV) {
    return (
      <aside className="ad-slot ad-slot-preview" aria-label="Publicidad">
        <span className="ad-slot-label">Publicidad</span>
        <div className="ad-slot-placeholder">Aquí aparecerá el anuncio</div>
      </aside>
    )
  }

  if (!enabled) return null

  return (
    <aside className="ad-slot" aria-label="Publicidad">
      <span className="ad-slot-label">Publicidad</span>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={ADSENSE_SLOT}
        data-ad-format="horizontal"
        data-full-width-responsive="true"
      />
    </aside>
  )
}
