import { useCallback, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { CURRENCIES } from '../constants'
import { useFeedback } from '../hooks/useFeedback'
import { useFinanceData } from '../hooks/useFinanceData'
import { useProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import { forgetUser, type FlushResult } from '../lib/sync'
import type {
  ActionResult,
  Budget,
  BudgetInput,
  Currency,
  DashboardAnchor,
  GoalInput,
  NavSection,
  Preferences,
  SavingsGoal,
  SettingsView,
  Transaction,
  TransactionInput
} from '../types'
import {
  EMPTY_FILTERS,
  filterTransactions,
  getMonthlyComparison,
  getPendingRecurring,
  sumByType,
  type ListFilters
} from '../utils/finance'
import { getTodayISO } from '../utils/money'
import { BudgetsSection } from './BudgetsSection'
import { ChartsSection } from './ChartsSection'
import { BudgetModal, GoalModal, TransactionModal } from './FormModals'
import { GoalsSection } from './GoalsSection'
import { RecurringBanner, SummaryCards } from './Overview'
import { ReportsSection } from './ReportsSection'
import { SettingsSection, type ImportOutcome } from './SettingsSection'
import { Sidebar } from './Sidebar'
import { SupportSection } from './SupportCenter'
import { AdSlot } from './AdSlot'
import { TransactionsSection } from './TransactionsSection'
import { Toasts } from './ui'

type ModalState =
  | { kind: 'transaction'; item: Transaction | null }
  | { kind: 'budget'; item: Budget | null }
  | { kind: 'goal'; item: SavingsGoal | null }
  | null

const IMPORT_CHUNK_SIZE = 500

export function Dashboard({
  user,
  preferences,
  updatePreferences,
  onOpenAdmin
}: {
  user: User
  preferences: Preferences
  updatePreferences: (p: Partial<Preferences>) => void
  /** Solo para administradoras: vuelve a la consola de administración. */
  onOpenAdmin?: () => void
}) {
  const feedback = useFeedback()
  const [todayISO] = useState(getTodayISO)
  const [currency, setCurrency] = useState<Currency>(preferences.defaultCurrency)

  // Las preferencias guardadas en el servidor llegan después del primer render.
  const applyServerPreferences = useCallback(
    (p: Partial<Preferences>) => {
      updatePreferences(p)
      if (p.defaultCurrency) setCurrency(p.defaultCurrency)
    },
    [updatePreferences]
  )

  const profile = useProfile(user, applyServerPreferences)
  // Aviso cuando se suben los cambios hechos sin internet.
  const { fail: notifyFail, success: notifySuccess } = feedback
  const reportSync = useCallback(
    ({ synced, failed }: FlushResult) => {
      if (failed.length > 0) {
        notifyFail(
          `${failed.length === 1 ? 'Un cambio hecho' : `${failed.length} cambios hechos`} sin conexión no se pudo guardar: ${failed[0]}`
        )
      } else if (synced > 0) {
        notifySuccess(
          synced === 1
            ? 'Se subió el cambio que hiciste sin conexión.'
            : `Se subieron los ${synced} cambios que hiciste sin conexión.`
        )
      }
    },
    [notifyFail, notifySuccess]
  )
  const { transactions, budgets, goals, contributeToGoal, online, pending } = useFinanceData(user.id, reportSync)

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard')
  const [activeAnchor, setActiveAnchor] = useState<DashboardAnchor>('overview')
  const [settingsView, setSettingsView] = useState<SettingsView>('main')
  const [modal, setModal] = useState<ModalState>(null)
  const [filters, setFilters] = useState<ListFilters>(EMPTY_FILTERS)
  const [reportDates, setReportDates] = useState({ startDate: '', endDate: '' })

  const overviewRef = useRef<HTMLElement | null>(null)
  const budgetsRef = useRef<HTMLElement | null>(null)
  const goalsRef = useRef<HTMLElement | null>(null)
  const reportsRef = useRef<HTMLElement | null>(null)
  const transactionsRef = useRef<HTMLElement | null>(null)

  const userName = profile.displayName
  // "NATANIEL MONSERRATE" → "Nataniel"
  const rawFirst = userName.split(' ')[0] ?? ''
  const firstName = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase()
  const longDate = useMemo(() => {
    const [y, m, d] = todayISO.split('-').map(Number)
    const text = new Date(y, m - 1, d, 12).toLocaleDateString('es-DO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    })
    return text.charAt(0).toUpperCase() + text.slice(1)
  }, [todayISO])

  // ---------- Datos derivados ----------

  const currencyTransactions = useMemo(
    () => transactions.items.filter(t => t.currency === currency),
    [transactions.items, currency]
  )
  const filteredTransactions = useMemo(
    () => filterTransactions(transactions.items, { ...filters, currency }),
    [transactions.items, filters, currency]
  )
  const reportTransactions = useMemo(
    () =>
      currencyTransactions.filter(
        t =>
          (!reportDates.startDate || t.transaction_date >= reportDates.startDate) &&
          (!reportDates.endDate || t.transaction_date <= reportDates.endDate)
      ),
    [currencyTransactions, reportDates]
  )
  const totals = useMemo(() => sumByType(currencyTransactions), [currencyTransactions])
  const comparison = useMemo(
    () => getMonthlyComparison(currencyTransactions, todayISO),
    [currencyTransactions, todayISO]
  )
  const pendingRecurring = useMemo(
    () => getPendingRecurring(transactions.items, currency, todayISO),
    [transactions.items, currency, todayISO]
  )
  const currencyBudgets = useMemo(
    () => budgets.items.filter(b => b.currency === currency),
    [budgets.items, currency]
  )
  const currencyGoals = useMemo(
    () => goals.items.filter(g => g.currency === currency),
    [goals.items, currency]
  )

  const loadErrors = [
    transactions.loadError && `movimientos (${transactions.loadError})`,
    budgets.loadError && `presupuestos (${budgets.loadError})`,
    goals.loadError && `metas (${goals.loadError})`,
    profile.loadError
  ].filter(Boolean)

  // ---------- Navegación ----------

  const navigateTo = (anchor: DashboardAnchor) => {
    const refs = {
      overview: overviewRef,
      budgets: budgetsRef,
      goals: goalsRef,
      reports: reportsRef,
      transactions: transactionsRef
    }
    setActiveSection('dashboard')
    setActiveAnchor(anchor)
    // Doble rAF: si venimos de Configuración, la sección aún no está montada.
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        refs[anchor].current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      )
    )
  }

  const closeModal = useCallback(() => setModal(null), [])
  const openModal = (next: ModalState) => {
    feedback.clear()
    setModal(next)
  }

  // ---------- Guardado ----------

  const saveTransaction = async (input: TransactionInput): Promise<ActionResult> => {
    const editing = modal?.kind === 'transaction' ? modal.item : null
    const { error } = editing
      ? await transactions.update(editing.id, input)
      : await transactions.insert(input)
    if (error) return 'No se pudo guardar el movimiento: ' + error.message

    setCurrency(input.currency)
    setModal(null)
    feedback.success(editing ? 'Movimiento actualizado correctamente.' : 'Movimiento guardado correctamente.')
    return null
  }

  const saveBudget = async (input: BudgetInput): Promise<ActionResult> => {
    const editing = modal?.kind === 'budget' ? modal.item : null
    const { error } = editing ? await budgets.update(editing.id, input) : await budgets.insert(input)
    if (error) {
      return error.code === '23505'
        ? 'Ya existe un presupuesto para esa categoría, moneda y período.'
        : 'No se pudo guardar el presupuesto: ' + error.message
    }
    setCurrency(input.currency)
    setModal(null)
    feedback.success(editing ? '¡Presupuesto actualizado correctamente!' : '¡Presupuesto guardado correctamente!')
    return null
  }

  const saveGoal = async (input: GoalInput): Promise<ActionResult> => {
    const editing = modal?.kind === 'goal' ? modal.item : null
    const { error } = editing ? await goals.update(editing.id, input) : await goals.insert(input)
    if (error) return 'No se pudo guardar la meta: ' + error.message

    setCurrency(input.currency)
    setModal(null)
    feedback.success(editing ? '¡Meta de ahorro actualizada!' : '¡Nueva meta de ahorro creada!')
    return null
  }

  const deleteWith =
    (
      remove: (id: string) => Promise<{ error: { message: string } | null }>,
      label: string,
      successText: string
    ) =>
    async (item: { id: string }): Promise<ActionResult> => {
      const { error } = await remove(item.id)
      if (error) {
        const text = `No se pudo eliminar ${label}: ${error.message}`
        feedback.fail(text)
        return text
      }
      feedback.success(successText)
      return null
    }

  const handleContribution = async (goal: SavingsGoal, amount: number, deduct: boolean) => {
    const error = await contributeToGoal(goal, amount, deduct)
    if (!error) {
      feedback.success(
        deduct
          ? `Aporte registrado y descontado de tu balance (${goal.title}).`
          : `Aporte registrado en "${goal.title}".`
      )
    }
    return error
  }

  // ---------- Recurrentes ----------

  const registerRecurring = async (template: Transaction) => {
    const { error } = await transactions.insert({
      type: template.type,
      description: template.description,
      amount: template.amount,
      currency: template.currency,
      category: template.category,
      transaction_date: getTodayISO(),
      is_recurring: true,
      recurrence_frequency: template.recurrence_frequency || 'monthly'
    })
    if (error) feedback.fail('No se pudo registrar el movimiento recurrente: ' + error.message)
    else feedback.success(`"${template.description}" registrado en este mes.`)
  }

  const stopRecurring = async (template: Transaction) => {
    const { error } = await transactions.update(template.id, {
      is_recurring: false,
      recurrence_frequency: null
    })
    if (error) feedback.fail('No se pudo detener el recordatorio: ' + error.message)
    else feedback.success(`Ya no te recordaremos "${template.description}".`)
  }

  // ---------- Preferencias ----------

  const savePreference = async (updates: Partial<Preferences>, successText?: string) => {
    updatePreferences(updates)
    const error = await profile.syncPreferences(updates)
    if (error) feedback.fail(error)
    else if (successText) feedback.success(successText)
  }

  const toggleTheme = () =>
    savePreference({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })

  // ---------- Exportar / importar ----------

  const guardEmpty = (list: Transaction[]) => {
    if (list.length > 0) return true
    feedback.fail('No hay movimientos para exportar en la selección actual.')
    return false
  }


  // Excel y PDF son librerías pesadas: se descargan solo cuando se usan.
  const loadIO = () => import('../utils/importExport')

  const runExport = async (
    action: (io: Awaited<ReturnType<typeof loadIO>>) => void | Promise<void>,
    successText: string
  ) => {
    try {
      await action(await loadIO())
      feedback.success(successText)
    } catch {
      feedback.fail('No se pudo generar el archivo.')
    }
  }

  const handleImport = async (file: File): Promise<ImportOutcome | string> => {
    feedback.clear()
    let rows: Record<string, unknown>[]
    let parseImportRows: Awaited<ReturnType<typeof loadIO>>['parseImportRows']
    try {
      const io = await loadIO()
      parseImportRows = io.parseImportRows
      rows = await io.readSpreadsheet(file)
    } catch {
      feedback.fail('No se pudo leer el archivo seleccionado.')
      return 'error'
    }

    if (rows.length === 0) {
      feedback.fail('El archivo está vacío o no tiene filas válidas.')
      return 'error'
    }

    const parsed = parseImportRows(rows, currency)
    if (parsed.rows.length === 0) {
      feedback.fail(
        'No se encontraron registros válidos. Usa columnas: Descripción, Tipo, Categoría, Monto, Moneda, Fecha.'
      )
      return { imported: 0, skipped: parsed.skipped }
    }

    let imported = 0
    for (let i = 0; i < parsed.rows.length; i += IMPORT_CHUNK_SIZE) {
      const { data, error } = await transactions.insertMany(parsed.rows.slice(i, i + IMPORT_CHUNK_SIZE))
      if (error) {
        feedback.fail(
          `Se importaron ${imported} movimientos, pero falló el resto: ${error.message}`
        )
        return { imported, skipped: parsed.skipped }
      }
      imported += data.length
    }

    feedback.success(
      parsed.skipped.length > 0
        ? `Se importaron ${imported} movimientos (${parsed.skipped.length} filas omitidas).`
        : `¡Se importaron ${imported} movimientos correctamente!`
    )
    return { imported, skipped: parsed.skipped }
  }

  const handleLogout = async () => {
    if (
      pending > 0 &&
      !window.confirm(
        `Tienes ${pending === 1 ? 'un cambio' : `${pending} cambios`} sin subir porque no hay conexión. ` +
          'Si cierras sesión ahora se perderán. ¿Cerrar sesión de todas formas?'
      )
    ) {
      return
    }
    // Sin internet solo se puede cerrar la sesión en este dispositivo.
    const { error } = await supabase.auth.signOut(navigator.onLine ? undefined : { scope: 'local' })
    if (error) {
      feedback.fail(error.message)
      return
    }
    await forgetUser(user.id)
  }

  const sendPasswordReset = async () => {
    feedback.clear()
    if (!user.email) return
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/`
    })
    if (error) feedback.fail(error.message)
    else feedback.success('Te enviamos un enlace para restablecer tu contraseña.')
  }

  // ---------- Render ----------

  return (
    <main className="finance-dashboard">
      <Sidebar
        activeSection={activeSection}
        activeAnchor={activeAnchor}
        onNavigate={navigateTo}
        onOpenSettings={() => {
          setActiveSection('settings')
          setSettingsView('main')
        }}
        onOpenSupport={() => {
          setActiveSection('support')
          window.scrollTo({ top: 0 })
        }}
        theme={preferences.theme}
        onToggleTheme={toggleTheme}
        userName={userName}
        onLogout={handleLogout}
        onOpenAdmin={onOpenAdmin}
      />

      <section className="dashboard-content">
        <header
          ref={overviewRef}
          className="dashboard-header"
        >
          <div>
            <p className="header-date">{longDate}</p>
            <h1>Hola, {firstName}</h1>
          </div>

          <div className="header-actions">
            <select
              aria-label="Moneda que se muestra"
              value={currency}
              onChange={e => setCurrency(e.target.value as Currency)}
            >
              {CURRENCIES.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="primary-button"
              onClick={() => openModal({ kind: 'transaction', item: null })}
            >
              + Movimiento
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => openModal({ kind: 'budget', item: null })}
            >
              + Presupuesto
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => openModal({ kind: 'goal', item: null })}
            >
              + Meta
            </button>
          </div>
        </header>

        <Toasts
          message={feedback.message}
          error={feedback.error}
          onCloseMessage={() => feedback.setMessage('')}
          onCloseError={() => feedback.setError('')}
        />

        {(!online || pending > 0) && (
          <div className={`sync-status ${online ? 'is-syncing' : ''}`} role="status">
            <span className="sync-status-dot" aria-hidden="true" />
            <p>
              {online ? (
                <>
                  <strong>Subiendo tus cambios…</strong>{' '}
                  {pending === 1 ? 'Queda 1 cambio' : `Quedan ${pending} cambios`} hechos sin conexión.
                </>
              ) : (
                <>
                  <strong>Sin conexión.</strong> Puedes seguir usando la app: lo que guardes se queda en
                  este dispositivo y se sube solo cuando vuelva internet
                  {pending > 0 && ` (${pending === 1 ? '1 cambio pendiente' : `${pending} cambios pendientes`})`}.
                </>
              )}
            </p>
          </div>
        )}

        {loadErrors.length > 0 && (
          <div className="error-message" role="alert" style={{ marginBottom: '18px' }}>
            No se pudieron cargar: {loadErrors.join(' · ')}.{' '}
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                transactions.reload()
                budgets.reload()
                goals.reload()
              }}
            >
              Reintentar
            </button>
          </div>
        )}

        {modal?.kind === 'transaction' && (
          <TransactionModal
            initial={modal.item}
            defaultCurrency={currency}
            onSave={saveTransaction}
            onClose={closeModal}
          />
        )}
        {modal?.kind === 'budget' && (
          <BudgetModal
            initial={modal.item}
            defaultCurrency={currency}
            onSave={saveBudget}
            onClose={closeModal}
          />
        )}
        {modal?.kind === 'goal' && (
          <GoalModal
            initial={modal.item}
            defaultCurrency={currency}
            onSave={saveGoal}
            onClose={closeModal}
          />
        )}

        {activeSection === 'dashboard' ? (
          <>
            <RecurringBanner
              pending={pendingRecurring}
              onRegister={registerRecurring}
              onStop={stopRecurring}
            />

            <SummaryCards
              currency={currency}
              totalBalance={totals.balance}
              monthIncome={comparison.current.income}
              monthExpense={comparison.current.expense}
              monthBalance={comparison.current.balance}
              incomeVariation={comparison.income}
              expenseVariation={comparison.expense}
            />

            <BudgetsSection
              ref={budgetsRef}
              budgets={currencyBudgets}
              transactions={transactions.items}
              currency={currency}
              alertThreshold={preferences.alertThreshold}
              loading={budgets.loading || transactions.loading}
              onCreate={() => openModal({ kind: 'budget', item: null })}
              onEdit={item => openModal({ kind: 'budget', item })}
              onDelete={deleteWith(budgets.remove, 'el presupuesto', 'Presupuesto eliminado.')}
            />

            <GoalsSection
              ref={goalsRef}
              goals={currencyGoals}
              currency={currency}
              loading={goals.loading}
              onCreate={() => openModal({ kind: 'goal', item: null })}
              onEdit={item => openModal({ kind: 'goal', item })}
              onDelete={deleteWith(goals.remove, 'la meta', 'Meta de ahorro eliminada.')}
              onContribute={handleContribution}
            />

            <ReportsSection
              ref={reportsRef}
              transactions={reportTransactions}
              currency={currency}
              startDate={reportDates.startDate}
              endDate={reportDates.endDate}
              onChangeDates={setReportDates}
              onExportExcel={() =>
                guardEmpty(reportTransactions) &&
                runExport(
                  io =>
                    io.exportToExcel(reportTransactions, {
                      title: 'Reporte financiero',
                      owner: userName,
                      period: { start: reportDates.startDate, end: reportDates.endDate },
                      fileName: `FinanControl_Reporte_${currency}.xlsx`
                    }),
                  'Archivo Excel generado correctamente.'
                )
              }
              onExportPDF={() =>
                guardEmpty(reportTransactions) &&
                runExport(
                  io =>
                    io.exportToPDF(reportTransactions, {
                      currency,
                      title: 'Reporte financiero',
                      owner: userName,
                      period: { start: reportDates.startDate, end: reportDates.endDate }
                    }),
                  'Reporte PDF generado correctamente.'
                )
              }
            />

            <ChartsSection
              transactions={currencyTransactions}
              currency={currency}
              todayISO={todayISO}
            />

            <TransactionsSection
              key={currency}
              ref={transactionsRef}
              transactions={filteredTransactions}
              loading={transactions.loading}
              filters={filters}
              onChangeFilters={setFilters}
              onCreate={() => openModal({ kind: 'transaction', item: null })}
              onEdit={item => openModal({ kind: 'transaction', item })}
              onDelete={deleteWith(transactions.remove, 'el movimiento', 'Movimiento eliminado.')}
              onExportPDF={() =>
                guardEmpty(filteredTransactions) &&
                runExport(
                  io =>
                    io.exportToPDF(filteredTransactions, {
                      currency,
                      title: 'Movimientos',
                      owner: userName,
                      period: { start: filters.startDate, end: filters.endDate },
                      fileName: 'FinanControl_Movimientos.pdf'
                    }),
                  'Reporte PDF generado correctamente.'
                )
              }
            />
          </>
        ) : activeSection === 'support' ? (
          <SupportSection account={{ name: userName, email: user.email ?? '' }} />
        ) : (
          <SettingsSection
            view={settingsView}
            onChangeView={setSettingsView}
            email={user.email ?? ''}
            displayName={userName}
            profileLoading={profile.loading}
            onSaveName={async name => {
              const error = await profile.saveName(name)
              if (!error) feedback.success('Perfil actualizado correctamente.')
              return error
            }}
            preferences={preferences}
            onToggleTheme={toggleTheme}
            onChangeCurrency={next => {
              setCurrency(next)
              savePreference({ defaultCurrency: next }, `Moneda predeterminada actualizada a ${next}.`)
            }}
            onChangeThreshold={next =>
              savePreference(
                { alertThreshold: next },
                `Alerta preventiva configurada al ${next}% del presupuesto.`
              )
            }
            onSendPasswordReset={sendPasswordReset}
            onPasswordChanged={() => feedback.success('Contraseña actualizada correctamente.')}
            counts={{
              transactions: transactions.items.length,
              budgets: budgets.items.length,
              goals: goals.items.length
            }}
            onImport={handleImport}
            onExportAllExcel={() =>
              guardEmpty(transactions.items) &&
              runExport(
                io =>
                  io.exportToExcel(transactions.items, {
                    title: 'Historial completo',
                    owner: userName,
                    period: 'all',
                    fileName: 'FinanControl_Historial_Completo.xlsx'
                  }),
                'Archivo Excel generado correctamente.'
              )
            }
            onExportCurrencyPDF={() =>
              guardEmpty(currencyTransactions) &&
              runExport(
                io =>
                  io.exportToPDF(currencyTransactions, {
                    currency,
                    title: 'Historial completo',
                    owner: userName,
                    period: 'all',
                    fileName: `FinanControl_Historial_${currency}.pdf`
                  }),
                'Reporte PDF generado correctamente.'
              )
            }
          />
        )}

        <AdSlot />

        <footer className="dashboard-footer">
          FinanControl © {todayISO.slice(0, 4)} · Tu dinero, bajo control.
        </footer>
      </section>
    </main>
  )
}
