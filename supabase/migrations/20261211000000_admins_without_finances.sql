-- Las cuentas de administrador no son cuentas financieras.
--
-- 1. Las administradoras no pueden crear ni modificar movimientos,
--    presupuestos ni metas (políticas restrictivas: se suman a las de
--    "solo lo propio" que ya existen).
-- 2. Las estadísticas del panel cuentan solo datos de clientes; si una
--    cuenta con datos se convierte en administradora, sus datos dejan de
--    sumar en los totales.

-- ---------- 1. Bloqueo de escritura para administradoras ----------

create policy transactions_insert_not_admin on public.transactions
  as restrictive for insert to authenticated
  with check (not (select public.is_admin()));

create policy transactions_update_not_admin on public.transactions
  as restrictive for update to authenticated
  with check (not (select public.is_admin()));

create policy budgets_insert_not_admin on public.budgets
  as restrictive for insert to authenticated
  with check (not (select public.is_admin()));

create policy budgets_update_not_admin on public.budgets
  as restrictive for update to authenticated
  with check (not (select public.is_admin()));

create policy goals_insert_not_admin on public.goals
  as restrictive for insert to authenticated
  with check (not (select public.is_admin()));

create policy goals_update_not_admin on public.goals
  as restrictive for update to authenticated
  with check (not (select public.is_admin()));

-- ---------- 2. Estadísticas solo de clientes ----------

create or replace function public.admin_get_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  perform public.assert_admin();

  with client_transactions as (
    select t.* from public.transactions t
    where not exists (select 1 from public.admins a where a.user_id = t.user_id)
  ),
  client_budgets as (
    select b.* from public.budgets b
    where not exists (select 1 from public.admins a where a.user_id = b.user_id)
  ),
  client_goals as (
    select g.* from public.goals g
    where not exists (select 1 from public.admins a where a.user_id = g.user_id)
  ),
  months as (
    select generate_series(
      date_trunc('month', now()) - interval '5 months',
      date_trunc('month', now()),
      interval '1 month'
    ) as month
  )
  select jsonb_build_object(
    'total_users',        (select count(*) from auth.users),
    'new_users_30d',      (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'active_users_30d',   (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'unconfirmed_users',  (select count(*) from auth.users where email_confirmed_at is null),
    'banned_users',       (select count(*) from auth.users where banned_until > now()),
    'admins',             (select count(*) from public.admins),
    'total_transactions', (select count(*) from client_transactions),
    'transactions_30d',   (select count(*) from client_transactions where created_at > now() - interval '30 days'),
    'total_budgets',      (select count(*) from client_budgets),
    'total_goals',        (select count(*) from client_goals),
    'completed_goals',    (select count(*) from client_goals where current_amount >= target_amount),
    'transactions_by_currency', (
      select coalesce(jsonb_object_agg(currency, n), '{}'::jsonb)
      from (select currency, count(*) as n from client_transactions group by currency) c
    ),
    'by_month', (
      select jsonb_agg(
        jsonb_build_object(
          'month', to_char(m.month, 'YYYY-MM'),
          'signups', (select count(*) from auth.users u
                      where date_trunc('month', u.created_at) = m.month),
          'transactions', (select count(*) from client_transactions t
                           where date_trunc('month', t.created_at) = m.month)
        ) order by m.month
      )
      from months m
    )
  ) into result;

  return result;
end;
$$;

revoke execute on function public.admin_get_stats() from public, anon;
grant execute on function public.admin_get_stats() to authenticated;
