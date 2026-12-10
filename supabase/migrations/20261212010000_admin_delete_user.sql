-- =====================================================================
-- FinanControl · Eliminar una cuenta desde la consola de administración
--
-- Borra el usuario de auth.users. Por las claves foráneas con
-- ON DELETE CASCADE se eliminan también su perfil, movimientos,
-- presupuestos y metas (y sus sesiones e identidades de Auth).
-- Las solicitudes de soporte no tienen cascada, así que se borran aquí:
-- las enviadas con la cuenta y las enviadas sin sesión con su correo.
--
-- Salvaguardas: solo administradores; no puedes borrarte a ti mismo ni a
-- otro administrador (hay que quitarle el rol antes); hay que repetir el
-- correo de la cuenta para confirmar. Queda constancia en admin_audit_log
-- (solo el correo y cuántos registros se borraron, nunca su contenido).
-- =====================================================================

create or replace function public.admin_delete_user(target uuid, confirm_email text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target_email text;
  n_transactions bigint;
  n_budgets bigint;
  n_goals bigint;
  n_tickets bigint;
begin
  perform public.assert_admin();

  select u.email into target_email from auth.users u where u.id = target;
  if not found then
    raise exception 'El usuario no existe.' using errcode = 'P0002';
  end if;
  if target = (select auth.uid()) then
    raise exception 'No puedes eliminar tu propia cuenta desde aquí.' using errcode = '42501';
  end if;
  if exists (select 1 from public.admins a where a.user_id = target) then
    raise exception 'Quita primero el rol de administrador a este usuario.' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(confirm_email, ''))) <> lower(target_email) then
    raise exception 'El correo de confirmación no coincide.' using errcode = '22023';
  end if;

  select count(*) into n_transactions from public.transactions t where t.user_id = target;
  select count(*) into n_budgets from public.budgets b where b.user_id = target;
  select count(*) into n_goals from public.goals g where g.user_id = target;

  delete from public.support_tickets s
   where s.user_id = target or lower(s.email) = lower(target_email);
  get diagnostics n_tickets = row_count;

  -- Cascada: profiles, transactions, budgets, goals, sesiones, identidades.
  delete from auth.users u where u.id = target;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_email, details)
  values ((select auth.uid()), 'delete_user', target, target_email,
          jsonb_build_object(
            'transactions', n_transactions,
            'budgets', n_budgets,
            'goals', n_goals,
            'support_tickets', n_tickets
          ));
end;
$$;

revoke execute on function public.admin_delete_user(uuid, text) from public, anon;
grant execute on function public.admin_delete_user(uuid, text) to authenticated;
