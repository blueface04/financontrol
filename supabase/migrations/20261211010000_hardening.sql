-- Endurecimiento tras las pruebas de ataque.
--
-- 1. Límites de longitud y coherencia en los textos y fechas: la web ya los
--    limita, pero la API se puede llamar directamente.
-- 2. Permisos por columna: el usuario solo puede escribir las columnas que la
--    app usa; las fechas de creación (created_at) dejan de ser editables.
-- 3. El rol anónimo pierde todo acceso a las tablas de datos (nunca lo usa la
--    app), y nadie conserva TRUNCATE / TRIGGER / REFERENCES.

-- ---------- 1. Límites ----------

alter table public.transactions
  add constraint transactions_description_length
    check (char_length(btrim(description)) between 1 and 200),
  add constraint transactions_category_length
    check (char_length(category) <= 200),
  add constraint transactions_date_range
    check (transaction_date between date '1990-01-01' and date '2100-12-31');

alter table public.budgets
  add constraint budgets_category_length
    check (char_length(category) between 1 and 200);

alter table public.goals
  add constraint goals_title_length
    check (char_length(btrim(title)) between 1 and 120),
  add constraint goals_target_date_range
    check (target_date is null or target_date between date '1990-01-01' and date '2100-12-31');

alter table public.profiles
  add constraint profiles_full_name_length
    check (full_name is null or char_length(full_name) <= 100);

-- ---------- 2. Permisos por columna ----------

revoke insert, update on public.transactions, public.budgets, public.goals, public.profiles
  from authenticated;

grant insert (user_id, type, description, amount, currency, category, transaction_date,
              is_recurring, recurrence_frequency)
  on public.transactions to authenticated;
grant update (type, description, amount, currency, category, transaction_date,
              is_recurring, recurrence_frequency)
  on public.transactions to authenticated;

grant insert (user_id, category, monthly_limit, currency, month, year)
  on public.budgets to authenticated;
grant update (category, monthly_limit, currency, month, year)
  on public.budgets to authenticated;

grant insert (user_id, title, target_amount, current_amount, currency, target_date)
  on public.goals to authenticated;
grant update (title, target_amount, current_amount, currency, target_date)
  on public.goals to authenticated;

-- El perfil se guarda con upsert (incluye id); la política RLS impide usar
-- un id ajeno.
grant insert (id, full_name, default_currency, alert_threshold, theme)
  on public.profiles to authenticated;
grant update (id, full_name, default_currency, alert_threshold, theme)
  on public.profiles to authenticated;

-- ---------- 3. Permisos sobrantes ----------

revoke all on public.transactions, public.budgets, public.goals, public.profiles from anon;
revoke truncate, references, trigger
  on public.transactions, public.budgets, public.goals, public.profiles
  from authenticated;
