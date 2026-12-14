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

  // Las cuentas de administrador y de cliente son aplicaciones distintas.
  // La key reinicia todo el estado al cambiar de usuario o cerrar sesión.
  if (role === 'admin') {
    return (
      <AdminConsole
        key={session.user.id}
        user={session.user}
        preferences={preferences}
        updatePreferences={updatePreferences}
      />
    )
  }

  return (
    <Dashboard
      key={session.user.id}
      user={session.user}
      preferences={preferences}
      updatePreferences={updatePreferences}
    />
  )
}

export default App
