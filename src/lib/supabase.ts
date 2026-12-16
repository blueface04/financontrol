import { createClient, type Session } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Faltan las variables de conexión de Supabase.');
}

/**
 * Si la página se abrió desde el enlace de "olvidé mi contraseña". Se lee
 * antes de crear el cliente, porque Supabase borra el enlace de la barra de
 * direcciones en cuanto lo procesa.
 */
export const openedFromRecoveryLink =
  typeof window !== 'undefined' && /(^|[#&?])type=recovery(&|$)/.test(window.location.hash);

/** Enlace del correo vencido o ya usado (Supabase lo indica en la dirección). */
export const openedWithExpiredLink =
  typeof window !== 'undefined' && /error_code=otp_expired|error=access_denied/.test(window.location.hash);

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);

// Donde Supabase guarda la sesión en el navegador (su nombre por defecto).
const SESSION_STORAGE_KEY = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

/**
 * La sesión guardada en el dispositivo, aunque su permiso de acceso haya
 * vencido. Sin internet Supabase no puede renovarla y la da por cerrada; con
 * esta copia la persona sigue viendo sus datos guardados hasta que vuelva la
 * conexión, y entonces Supabase la renueva sola (o la cierra si ya no vale).
 */
export function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    const stored = raw ? JSON.parse(raw) : null;
    return stored?.user?.id && stored.refresh_token ? (stored as Session) : null;
  } catch {
    return null;
  }
}
