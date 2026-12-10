-- =====================================================================
-- FinanControl · Soporte
--
-- * Cualquiera (con o sin sesión) puede enviar una solicitud de soporte,
--   pero solo a través de public.submit_support_ticket(): la tabla no
--   admite inserciones directas. La función valida los datos y aplica
--   límites anti-spam.
-- * Un usuario con sesión ve sus propias solicitudes y las respuestas.
-- * Los administradores las listan y responden con funciones RPC que
--   comprueban el rol; cada respuesta queda en admin_audit_log.
-- =====================================================================

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  name text not null,
  email text not null,
  category text not null,
  subject text not null,
  message text not null,
  status text not null default 'open',
  admin_reply text,
  replied_at timestamptz,
  replied_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint support_name_len check (char_length(btrim(name)) between 1 and 100),
  constraint support_email_format check (
    char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  constraint support_category_valid check (
    category in ('account', 'data', 'bug', 'suggestion', 'other')
  ),
  constraint support_subject_len check (char_length(btrim(subject)) between 3 and 120),
  constraint support_message_len check (char_length(btrim(message)) between 10 and 2000),
  constraint support_status_valid check (status in ('open', 'answered', 'closed')),
  constraint support_reply_len check (admin_reply is null or char_length(admin_reply) <= 2000)
);

create index if not exists support_tickets_user_idx on public.support_tickets (user_id);
create index if not exists support_tickets_created_idx on public.support_tickets (created_at desc);
create index if not exists support_tickets_email_idx on public.support_tickets (lower(email), created_at);
create index if not exists support_tickets_replied_by_idx on public.support_tickets (replied_by);

alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from anon, authenticated;

-- Lectura de las propias solicitudes (para ver las respuestas).
grant select on public.support_tickets to authenticated;

drop policy if exists support_tickets_select_own on public.support_tickets;
create policy support_tickets_select_own on public.support_tickets
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Enviar una solicitud ----------

create or replace function public.submit_support_ticket(
  p_name text,
  p_email text,
  p_category text,
  p_subject text,
  p_message text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  sender_email text;
  new_id uuid;
begin
  -- Con sesión se usa el correo de la cuenta, no el escrito en el formulario.
  if caller is not null then
    select u.email into sender_email from auth.users u where u.id = caller;
  end if;
  sender_email := lower(btrim(coalesce(sender_email, p_email, '')));

  -- Límites anti-spam. Con sesión se cuenta por cuenta, para que nadie
  -- pueda bloquear el soporte de otro usuario escribiendo su correo.
  if (select count(*) from public.support_tickets t
       where t.created_at > now() - interval '1 hour'
         and case when caller is not null then t.user_id = caller
                  else t.user_id is null and lower(t.email) = sender_email end) >= 3 then
    raise exception 'Has enviado varias solicitudes seguidas. Espera un poco antes de enviar otra.'
      using errcode = 'P0001';
  end if;

  if caller is not null and (select count(*) from public.support_tickets t
       where t.user_id = caller
         and t.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Has alcanzado el límite de solicitudes de hoy. Inténtalo mañana.'
      using errcode = 'P0001';
  end if;

  if caller is null and (select count(*) from public.support_tickets t
       where t.user_id is null
         and t.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'El soporte está recibiendo muchas solicitudes. Inténtalo más tarde.'
      using errcode = 'P0001';
  end if;

  insert into public.support_tickets (user_id, name, email, category, subject, message)
  values (caller, btrim(p_name), sender_email, p_category, btrim(p_subject), btrim(p_message))
  returning id into new_id;

  return new_id;
end;
$$;

-- ---------- Administración ----------

create or replace function public.admin_list_support_tickets()
returns table (
  id uuid,
  user_id uuid,
  name text,
  email text,
  category text,
  subject text,
  message text,
  status text,
  admin_reply text,
  replied_at timestamptz,
  replied_by_email text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();

  return query
  select t.id, t.user_id, t.name, t.email, t.category, t.subject, t.message,
         t.status, t.admin_reply, t.replied_at, u.email::text, t.created_at
  from public.support_tickets t
  left join auth.users u on u.id = t.replied_by
  order by (t.status = 'open') desc, t.created_at desc
  limit 500;
end;
$$;

create or replace function public.admin_update_support_ticket(
  ticket uuid,
  reply text,
  new_status text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  ticket_email text;
  ticket_user uuid;
  clean_reply text := nullif(btrim(coalesce(reply, '')), '');
begin
  perform public.assert_admin();

  if new_status not in ('open', 'answered', 'closed') then
    raise exception 'Estado no válido.' using errcode = '22023';
  end if;
  if new_status = 'answered' and clean_reply is null then
    raise exception 'Escribe una respuesta antes de marcarla como respondida.' using errcode = '22023';
  end if;

  select t.email, t.user_id into ticket_email, ticket_user
    from public.support_tickets t where t.id = ticket;
  if not found then
    raise exception 'La solicitud no existe.' using errcode = 'P0002';
  end if;

  update public.support_tickets t
     set status = new_status,
         admin_reply = coalesce(clean_reply, t.admin_reply),
         replied_at = case when clean_reply is not null then now() else t.replied_at end,
         replied_by = case when clean_reply is not null then (select auth.uid()) else t.replied_by end
   where t.id = ticket;

  insert into public.admin_audit_log (admin_id, action, target_user_id, target_email, details)
  values ((select auth.uid()),
          case when clean_reply is not null then 'reply_ticket' else 'update_ticket' end,
          ticket_user, ticket_email,
          jsonb_build_object('ticket', ticket, 'status', new_status));
end;
$$;

-- ---------- Permisos de ejecución ----------

revoke execute on function public.submit_support_ticket(text, text, text, text, text) from public;
revoke execute on function public.admin_list_support_tickets() from public, anon;
revoke execute on function public.admin_update_support_ticket(uuid, text, text) from public, anon;

grant execute on function public.submit_support_ticket(text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_list_support_tickets() to authenticated;
grant execute on function public.admin_update_support_ticket(uuid, text, text) to authenticated;
