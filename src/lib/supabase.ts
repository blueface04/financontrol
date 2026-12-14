import { createClient } from '@supabase/supabase-js';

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
