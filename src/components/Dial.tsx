import type { CSSProperties, ReactNode } from 'react'

const TICKS = 60
const SIZE = 240
const CENTER = SIZE / 2
const ARC_RADIUS = 86
const ARC_LENGTH = 2 * Math.PI * ARC_RADIUS

type DialTone = 'calm' | 'warning' | 'over'

/** Tono del arco según qué parte de los ingresos se ha gastado. */
const dialToneFor = (ratio: number | null): DialTone => {
  if (ratio === null || ratio < 0.7) return 'calm'
  if (ratio <= 1) return 'warning'
  return 'over'
}

/**
 * Esfera de cronógrafo: 60 marcas grabadas, índices cada 5 y un arco que
 * muestra `ratio` (0–1, se recorta a una vuelta). Sin ratio, solo la esfera.
 */
export function Dial({
  ratio,
  label,
  children,
  className = ''
}: {
  ratio: number | null
  label: string
  children?: ReactNode
  className?: string
}) {
  const clamped = ratio === null ? 0 : Math.min(Math.max(ratio, 0), 1)
  const tone = dialToneFor(ratio)

  return (
    <div className={`dial dial-${tone} ${className}`} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle className="dial-face" cx={CENTER} cy={CENTER} r={112} />
        <circle className="dial-bezel" cx={CENTER} cy={CENTER} r={104} />

        <g className="dial-ticks">
          {Array.from({ length: TICKS }, (_, i) => {
            const major = i % 5 === 0
            const angle = (i / TICKS) * 2 * Math.PI - Math.PI / 2
            const outer = 100
            const inner = major ? 90 : 95
            return (
              <line
                key={i}
                className={major ? 'dial-tick dial-tick-major' : 'dial-tick'}
                style={{ '--i': i } as CSSProperties}
                x1={CENTER + Math.cos(angle) * inner}
                y1={CENTER + Math.sin(angle) * inner}
                x2={CENTER + Math.cos(angle) * outer}
                y2={CENTER + Math.sin(angle) * outer}
              />
            )
          })}
        </g>

        <circle className="dial-track" cx={CENTER} cy={CENTER} r={ARC_RADIUS} />
        {ratio !== null && (
          <circle
            className="dial-arc"
            cx={CENTER}
            cy={CENTER}
            r={ARC_RADIUS}
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
            style={
              {
                '--arc-length': ARC_LENGTH,
                '--arc-offset': ARC_LENGTH * (1 - clamped)
              } as CSSProperties
            }
          />
        )}
      </svg>
      {children && <div className="dial-center">{children}</div>}
    </div>
  )
}
