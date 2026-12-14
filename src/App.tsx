import { useState } from 'react'
import './App.css'
import { AdminConsole } from './components/AdminConsole'
import { AuthPage } from './components/AuthPage'
import { Dashboard } from './components/Dashboard'
import { PasswordRecoveryScreen } from './components/PasswordForms'
import { openedWithExpiredLink } from './lib/supabase'
import { useAccountRole } from './hooks/useAccountRole'
import { useAuth } from './hooks/useAuth'
import { usePreferences } from './hooks/usePreferences'

function App() {
  const { session, authReady, recovering, finishRecovery } = useAuth()
  const { preferences, updatePreferences } = usePreferences()
  const role = useAccountRole(session?.user.id ?? null)
  const [adminMode, switchAdminMode] = useAdminMode()

  if (!authReady) {
    return <main className="dashboard-welcome">Cargando FinanControl...</main>
  }

  if (!session) {
    return (
      <AuthPage
        notice={
          openedWithExpiredLink
            ? 'El enlace del correo venció o ya se usó. Escribe tu correo y pulsa "¿Olvidaste tu contraseña?" para recibir uno nuevo.'
            : undefined
        }
      />
    )
  }

  // Entró con el enlace de "¿Olvidaste tu contraseña?": primero elige una nueva.
  if (recovering) {
    return <PasswordRecoveryScreen email={session.user.email ?? ''} onDone={finishRecovery} />
  }

  if (role === 'loading') {
    return <main className="dashboard-welcome">Preparando tu cuenta...</main>
  }

  // Una cuenta de administrador entra a la consola, y desde ahí puede pasar a
  // su propia vista de cliente y volver. La key reinicia todo el estado al
  // cambiar de usuario o cerrar sesión.
  if (role === 'admin' && adminMode === 'console') {
    return (
      <AdminConsole
        key={session.user.id}
        user={session.user}
        preferences={preferences}
        updatePreferences={updatePreferences}
        onOpenClientView={() => switchAdminMode('client')}
      />
    )
  }

  return (
    <Dashboard
      key={session.user.id}
      user={session.user}
      preferences={preferences}
      updatePreferences={updatePreferences}
      onOpenAdmin={role === 'admin' ? () => switchAdminMode('console') : undefined}
    />
  )
}

type AdminMode = 'console' | 'client'
const ADMIN_MODE_KEY = 'fc-admin-mode'

/** Vista elegida por una administradora; se recuerda al recargar la pestaña. */
function useAdminMode() {
  const [mode, setMode] = useState<AdminMode>(() => {
    try {
      return sessionStorage.getItem(ADMIN_MODE_KEY) === 'client' ? 'client' : 'console'
    } catch {
      return 'console'
    }
  })
  const switchMode = (next: AdminMode) => {
    try {
      sessionStorage.setItem(ADMIN_MODE_KEY, next)
    } catch {
      // Sin almacenamiento: vale con el estado en memoria.
    }
    setMode(next)
    window.scrollTo({ top: 0 })
  }
  return [mode, switchMode] as const
}

export default App
