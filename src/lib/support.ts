import { supabase } from './supabase'

/*
 * Solicitudes de soporte. Las reglas reales (validación, límites anti-spam,
 * quién ve qué) están en supabase/migrations/*_support_tickets.sql.
 */

export type SupportCategory = 'account' | 'data' | 'bug' | 'suggestion' | 'other'
export type SupportStatus = 'open' | 'answered' | 'closed'

export const SUPPORT_CATEGORIES: { value: SupportCategory; label: string }[] = [
  { value: 'account', label: 'Mi cuenta o acceso' },
  { value: 'data', label: 'Mis datos o reportes' },
  { value: 'bug', label: 'Algo no funciona' },
  { value: 'suggestion', label: 'Sugerencia' },
  { value: 'other', label: 'Otro tema' }
]

export const SUPPORT_STATUS_LABELS: Record<SupportStatus, string> = {
  open: 'Abierta',
  answered: 'Respondida',
  closed: 'Cerrada'
}

export const SUPPORT_LIMITS = { name: 100, subject: 120, message: 2000, minSubject: 3, minMessage: 10 }

export type SupportTicketInput = {
  name: string
  email: string
  category: SupportCategory
  subject: string
  message: string
}

export type SupportTicket = {
  id: string
  category: SupportCategory
  subject: string
  message: string
  status: SupportStatus
  admin_reply: string | null
  replied_at: string | null
  created_at: string
}

export type AdminSupportTicket = SupportTicket & {
  user_id: string | null
  name: string
  email: string
  replied_by_email: string | null
}

export const categoryLabel = (value: string) =>
  SUPPORT_CATEGORIES.find(c => c.value === value)?.label ?? value

/** Devuelve el primer problema del formulario, o null si está bien. */
export const validateTicket = (input: SupportTicketInput): string | null => {
  if (!input.name.trim()) return 'Escribe tu nombre.'
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) return 'Escribe un correo válido.'
  if (input.subject.trim().length < SUPPORT_LIMITS.minSubject) return 'Escribe un asunto un poco más largo.'
  if (input.message.trim().length < SUPPORT_LIMITS.minMessage)
    return `Cuéntanos un poco más (mínimo ${SUPPORT_LIMITS.minMessage} caracteres).`
  return null
}

export async function submitTicket(input: SupportTicketInput): Promise<string | null> {
  const { error } = await supabase.rpc('submit_support_ticket', {
    p_name: input.name.trim(),
    p_email: input.email.trim(),
    p_category: input.category,
    p_subject: input.subject.trim(),
    p_message: input.message.trim()
  })
  if (!error) return null
  // Los avisos de límite ya vienen redactados en español desde la base de datos.
  if (error.code === 'P0001') return error.message
  return 'No se pudo enviar tu solicitud. Revisa los datos e inténtalo de nuevo.'
}

export async function fetchMyTickets() {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('id, category, subject, message, status, admin_reply, replied_at, created_at')
    .order('created_at', { ascending: false })
  return { data: (data ?? []) as SupportTicket[], error: error?.message ?? null }
}

export async function fetchAdminTickets() {
  const { data, error } = await supabase.rpc('admin_list_support_tickets')
  return { data: (data ?? []) as AdminSupportTicket[], error: error?.message ?? null }
}

export async function updateAdminTicket(id: string, reply: string, status: SupportStatus) {
  const { error } = await supabase.rpc('admin_update_support_ticket', {
    ticket: id,
    reply,
    new_status: status
  })
  return error?.message ?? null
}
