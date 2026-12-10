-- Cuentas con teléfono: el registro se confirma con un código por SMS en
-- lugar de un correo.
--
-- Las cuentas nuevas no tienen correo (auth.users.email es null) sino teléfono
-- (auth.users.phone, en E.164 sin el "+"). Las funciones de administración
-- muestran como contacto el correo o, si no hay, el teléfono, y consideran
-- confirmada una cuenta cuando confirmó cualquiera de los dos
-- (auth.users.confirmed_at).
--
-- Los nombres de columna que devuelven (email, email_confirmed…) no cambian
-- para no romper la app; ahora significan "contacto" y "confirmada".

-- ---------- Contacto visible de una cuenta ----------

create or replace function public.account_contact(email text, phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(email, ''), '+' || nullif(phone, ''))
$$;

revoke execute on function public.account_contact(text, text) from public, anon, authenticated;

-- ---------- Estadísticas ----------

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
    'unconfirmed_users',  (select count(*) from auth.users where confirmed_at is null),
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

-- ---------- Lista de usuarios ----------

create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed boolean,
  is_banned boolean,
  is_admin boolean,
  transactions_count bigint,
  budgets_count bigint,
  goals_count bigint,
  last_activity_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();

  return query
  select
    u.id,
    public.account_contact(u.email, u.phone),
    p.full_name,
    u.created_at,
    u.last_sign_in_at,
    u.confirmed_at is not null,
    coalesce(u.banned_until > now(), false),
    exists (select 1 from public.admins a where a.user_id = u.id),
    (select count(*) from public.transactions t where t.user_id = u.id),
    (select count(*) from public.budgets b where b.user_id = u.id),
    (select count(*) from public.goals g where g.user_id = u.id),
    (select max(t.created_at) from public.transactions t where t.user_id = u.id)
  from auth.users u
  left join public.profiles p on p.id = u.id
  order by u.created_at desc;
end;
$$;

-- ---------- Acciones ----------

create or replace function public.admin_set_user_banned(target uuid, banned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_email text;
begin
  perform public.assert_admin();

  select public.account_contact(u.email, u.phone) into target_email from auth.users u where u.id = target;
  if not found then
    raise exception 'El usuario no existe.' using errcode = 'P0002';
  end if;
  if target = (select auth.uid()) then
    raise exception 'No puedes suspender tu propia cuenta.' using errcode = '42501';
  end if;
  if banned and exists (select 1 from public.admins a where a.user_id = target) then
    raise exception 'Quita primero el rol de administrador a este usuario.' using errcode = '42501';
  end if;

  update auth.users
     set banned_until = case when banned then '2999-12-31 00:00:00+00'::timestamptz else null end
   where id = target;

  -- Cierra sus sesiones abiertas (los refresh tokens se borran en cascada).
  if banned then
    delete from auth.sessions s where s.user_id = target;
  end if;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_email)
  values ((select auth.uid()), case when banned then 'suspend_user' else 'reactivate_user' end,
          target, target_email);
end;
$$;

create or replace function public.admin_set_admin(target uuid, make_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_email text;
  target_banned boolean;
begin
  perform public.assert_admin();

  select public.account_contact(u.email, u.phone), coalesce(u.banned_until > now(), false)
    into target_email, target_banned
    from auth.users u where u.id = target;
  if not found then
    raise exception 'El usuario no existe.' using errcode = 'P0002';
  end if;

  if make_admin then
    if target_banned then
      raise exception 'No puedes dar el rol de administrador a una cuenta suspendida.' using errcode = '42501';
    end if;
    insert into public.admins (user_id, granted_by)
    values (target, (select auth.uid()))
    on conflict (user_id) do nothing;
  else
    -- Impide quedarse sin administradores por accidente.
    if target = (select auth.uid()) then
      raise exception 'No puedes quitarte tu propio rol de administrador.' using errcode = '42501';
    end if;
    delete from public.admins a where a.user_id = target;
  end if;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_email)
  values ((select auth.uid()), case when make_admin then 'grant_admin' else 'revoke_admin' end,
          target, target_email);
end;
$$;

-- ---------- Registro de actividad ----------

create or replace function public.admin_list_audit(max_rows integer default 100)
returns table (
  id bigint,
  created_at timestamptz,
  admin_email text,
  action text,
  target_email text,
  details jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();

  return query
  select l.id, l.created_at, public.account_contact(u.email, u.phone), l.action, l.target_email, l.details
  from public.admin_audit_log l
  left join auth.users u on u.id = l.admin_id
  order by l.created_at desc
  limit least(greatest(max_rows, 1), 500);
end;
$$;

-- "create or replace" conserva los permisos de ejecución de cada función.
