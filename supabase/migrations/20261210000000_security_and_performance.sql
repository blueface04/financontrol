-- =====================================================================
-- FinanControl · Seguridad y rendimiento
--
-- 1. Rehace las políticas RLS: una por operación, solo para usuarios
--    autenticados y con (select auth.uid()) para que Postgres lo evalúe
--    una vez por consulta y no una vez por fila.
-- 2. Quita el permiso de ejecutar por API a las funciones internas.
-- 3. Índices adaptados a las consultas de la app.
-- 4. Restricciones que la app ya da por hechas.
-- =====================================================================

-- ---------- 1. Políticas RLS ----------

-- transactions
drop policy if exists "Users can view own transactions" on public.transactions;
drop policy if exists "Users can insert own transactions" on public.transactions;
drop policy if exists "Users can update own transactions" on public.transactions;
drop policy if exists "Users can delete own transactions" on public.transactions;

create policy "transactions_select_own" on public.transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "transactions_insert_own" on public.transactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "transactions_update_own" on public.transactions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "transactions_delete_own" on public.transactions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- budgets
drop policy if exists "Users can view their own budgets" on public.budgets;
drop policy if exists "Users can create their own budgets" on public.budgets;
drop policy if exists "Users can update their own budgets" on public.budgets;
drop policy if exists "Users can delete their own budgets" on public.budgets;

create policy "budgets_select_own" on public.budgets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "budgets_insert_own" on public.budgets
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "budgets_update_own" on public.budgets
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "budgets_delete_own" on public.budgets
  for delete to authenticated using ((select auth.uid()) = user_id);

-- goals
drop policy if exists "Users manage their own goals" on public.goals;

create policy "goals_select_own" on public.goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "goals_insert_own" on public.goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "goals_update_own" on public.goals
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "goals_delete_own" on public.goals
  for delete to authenticated using ((select auth.uid()) = user_id);

-- profiles (había dos políticas de UPDATE duplicadas; no se permite DELETE)
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- ---------- 2. Funciones internas fuera de la API ----------
-- Son funciones de trigger: la base de datos las ejecuta sola, nadie
-- necesita llamarlas por /rest/v1/rpc.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- ---------- 3. Índices ----------
-- La app lee los movimientos por usuario ordenados por fecha: un índice
-- compuesto sustituye a los dos sueltos (uno de ellos no se usaba).
create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc, created_at desc);
drop index if exists public.transactions_user_id_idx;
drop index if exists public.transactions_date_idx;

-- goals.user_id es clave foránea y no tenía índice.
create index if not exists goals_user_created_idx
  on public.goals (user_id, created_at desc);

-- budgets ya está cubierto por su índice único (empieza por user_id).

-- ---------- 4. Restricciones ----------
alter table public.transactions
  alter column category set default 'Otros',
  alter column category set not null,
  alter column created_at set not null,
  add constraint transactions_recurring_has_frequency
    check (not is_recurring or recurrence_frequency is not null);

alter table public.budgets
  alter column created_at set not null;

alter table public.profiles
  alter column created_at set not null,
  add constraint profiles_default_currency_check
    check (default_currency in ('DOP', 'USD', 'EUR')),
  add constraint profiles_alert_threshold_check
    check (alert_threshold in (70, 75, 80, 85, 90)),
  add constraint profiles_theme_check
    check (theme in ('light', 'dark'));
