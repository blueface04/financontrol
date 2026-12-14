import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ALERT_THRESHOLDS } from '../constants'
import type { ActionResult, Currency, Preferences, SettingsView } from '../types'
import { ChangePasswordForm } from './PasswordForms'
import { ThemeToggle } from './ThemeToggle'
import { CurrencySelect, Field } from './ui'

export type ImportOutcome = {
  imported: number
  skipped: { row: number; reason: string }[]
}

type Props = {
  view: SettingsView
  onChangeView: (view: SettingsView) => void
  email: string
  displayName: string
  profileLoading: boolean
  onSaveName: (name: string) => Promise<ActionResult>
  preferences: Preferences
  onToggleTheme: () => void
  onChangeCurrency: (currency: Currency) => void
  onChangeThreshold: (threshold: number) => void
  onSendPasswordReset: () => void
  onPasswordChanged: () => void
  counts: { transactions: number; budgets: number; goals: number }
  onImport: (file: File) => Promise<ImportOutcome | string>
  onExportAllExcel: () => void
  onExportCurrencyPDF: () => void
}

const OPTIONS: { view: SettingsView; icon: string; title: string; detail: (p: Props) => string }[] = [
  {
    view: 'profile',
    icon: '👤',
    title: 'Configurar perfil',
    detail: () => 'Actualiza tu nombre y consulta tu correo electrónico.'
  },
  {
    view: 'language',
    icon: '🎨',
    title: 'Apariencia',
    detail: p => `Tema ${p.preferences.theme === 'dark' ? 'oscuro' : 'claro'}.`
  },
  {
    view: 'region',
    icon: '📍',
    title: 'Moneda predeterminada',
    detail: p => `Moneda inicial al entrar: ${p.preferences.defaultCurrency}.`
  },
  {
    view: 'notifications',
    icon: '🔔',
    title: 'Alertas de presupuesto',
    detail: p => `Aviso preventivo configurado al ${p.preferences.alertThreshold}%.`
  },
  {
    view: 'security',
    icon: '🔒',
    title: 'Seguridad',
    detail: () => 'Cambia tu contraseña.'
  },
  {
    view: 'data',
    icon: '📁',
    title: 'Importar y exportar datos',
    detail: () => 'Carga desde Excel/CSV o descarga tus respaldos.'
  }
]

export function SettingsSection(props: Props) {
  const { view, onChangeView, preferences } = props

  return (
    <section className="settings-section">
      <div className="section-heading">
        <div>
          <h2>Configuración</h2>
          <p>Administra tus preferencias y los datos de tu cuenta.</p>
        </div>
        {view !== 'main' && (
          <button type="button" className="secondary-button" onClick={() => onChangeView('main')}>
            ← Volver a configuración
          </button>
        )}
      </div>

      {view === 'main' && (
        <div className="settings-grid">
          {OPTIONS.map(option => (
            <button
              key={option.view}
              type="button"
              className="settings-option"
              onClick={() => onChangeView(option.view)}
            >
              <span className="settings-icon" aria-hidden="true">
                {option.icon}
              </span>
              <span>
                <strong>{option.title}</strong>
                <small>{option.detail(props)}</small>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      )}

      {view === 'profile' && (
        <ProfileForm
          email={props.email}
          initialName={props.displayName}
          loading={props.profileLoading}
          onSave={props.onSaveName}
        />
      )}

      {view === 'language' && (
        <div className="settings-detail">
          <p>
            Tema visual: <strong>{preferences.theme === 'dark' ? 'Oscuro' : 'Claro'}</strong>. La
            aplicación está disponible en español.
          </p>
          <ThemeToggle
            theme={preferences.theme}
            onToggle={props.onToggleTheme}
            className="theme-toggle-inline"
          />
        </div>
      )}

      {view === 'region' && (
        <div className="settings-detail">
          <p>Elige la moneda que se cargará por defecto cada vez que inicies sesión:</p>
          <Field label="Moneda principal">
            <CurrencySelect
              value={preferences.defaultCurrency}
              onChange={props.onChangeCurrency}
              long
            />
          </Field>
        </div>
      )}

      {view === 'notifications' && (
        <div className="settings-detail">
          <p>
            Selecciona en qué porcentaje de consumo quieres recibir la alerta preventiva en tus
            presupuestos:
          </p>
          <Field label="Umbral de alerta preventiva">
            <select
              value={preferences.alertThreshold}
              onChange={e => props.onChangeThreshold(Number(e.target.value))}
            >
              {ALERT_THRESHOLDS.map(t => (
                <option key={t} value={t}>
                  {t}% del límite{t === 80 ? ' (Recomendado)' : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}

      {view === 'security' && (
        <div className="settings-detail">
          <h3 className="settings-subheading">Cambiar contraseña</h3>
          <ChangePasswordForm email={props.email} onChanged={props.onPasswordChanged} />

          <div className="settings-aside">
            <p>¿No recuerdas tu contraseña actual? Te enviamos un enlace a tu correo para crear una nueva.</p>
            <button type="button" className="secondary-button" onClick={props.onSendPasswordReset}>
              Enviar enlace al correo
            </button>
          </div>
        </div>
      )}

      {view === 'data' && <DataPanel {...props} />}
    </section>
  )
}

export function ProfileForm({
  email,
  initialName,
  loading,
  onSave
}: {
  email: string
  initialName: string
  loading: boolean
  onSave: (name: string) => Promise<ActionResult>
}) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean) {
      setError('El nombre no puede estar vacío.')
      return
    }
    setError('')
    const result = await onSave(clean)
    if (result) setError(result)
  }

  return (
    <form onSubmit={handleSubmit} className="transaction-form">
      <Field label="Correo electrónico">
        <input type="email" value={email} disabled />
      </Field>

      <Field label="Nombre completo">
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Tu nombre completo"
          disabled={loading}
          maxLength={80}
          required
        />
      </Field>

      {error && <div className="error-message full-span">{error}</div>}

      <button className="primary-button" disabled={loading}>
        {loading ? 'Guardando...' : 'Guardar perfil'}
      </button>
    </form>
  )
}

function DataPanel({ counts, onImport, onExportAllExcel, onExportCurrencyPDF }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [importing, setImporting] = useState(false)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    setOutcome(null)
    const result = await onImport(file)
    setImporting(false)
    if (typeof result !== 'string') setOutcome(result)
  }

  return (
    <div className="settings-detail">
      <p>
        Movimientos totales registrados: <strong>{counts.transactions}</strong> · Presupuestos:{' '}
        <strong>{counts.budgets}</strong> · Metas de ahorro: <strong>{counts.goals}</strong>.
      </p>
      <p>
        Para importar usa las columnas <strong>Descripción, Tipo, Categoría, Monto, Moneda, Fecha</strong>{' '}
        (el mismo formato que genera la exportación a Excel). El tipo puede ser Ingreso o Gasto y la
        fecha AAAA-MM-DD o DD/MM/AAAA.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        style={{ display: 'none' }}
        onChange={handleFile}
        aria-hidden="true"
        tabIndex={-1}
      />
      <div className="header-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={() => inputRef.current?.click()}
          disabled={importing}
        >
          {importing ? 'Importando...' : '📥 Importar Excel / CSV'}
        </button>
        <button type="button" className="primary-button" onClick={onExportAllExcel}>
          Exportar todo a Excel
        </button>
        <button type="button" className="primary-button" onClick={onExportCurrencyPDF}>
          Exportar moneda actual a PDF
        </button>
      </div>

      {outcome && outcome.skipped.length > 0 && (
        <div className="warning-message" role="status">
          <strong>
            Se importaron {outcome.imported} filas y se omitieron {outcome.skipped.length}:
          </strong>
          <ul style={{ margin: '8px 0 0', paddingLeft: '18px' }}>
            {outcome.skipped.slice(0, 10).map(s => (
              <li key={s.row}>
                Fila {s.row}: {s.reason}
              </li>
            ))}
            {outcome.skipped.length > 10 && <li>…y {outcome.skipped.length - 10} más.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
