-- Cineteca, installazione da zero su un progetto Supabase dedicato.
-- Crea tabelle, funzione di accesso, policy e versionamento senza migrare
-- dati da una V1. Dopo l'esecuzione aggiungi il titolare con la query in fondo.
begin;

create schema if not exists cineteca_privato;
revoke all on schema cineteca_privato from public, anon, authenticated;

create table if not exists cineteca_privato.accessi (
  ruolo text primary key check (ruolo in ('titolare', 'invitato')),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  base jsonb not null default '{}'::jsonb check (jsonb_typeof(base) = 'object'),
  check (ruolo = 'titolare' or base = '{}'::jsonb)
);
revoke all on cineteca_privato.accessi from public, anon, authenticated;
alter table cineteca_privato.accessi enable row level security;

create table if not exists public.cineteca_profili (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.cineteca_profili enable row level security;
revoke all on public.cineteca_profili from public, anon, authenticated;
grant select, insert(user_id, data), update(data) on public.cineteca_profili to authenticated;

-- Nessun parametro per scegliere l'utente. L'identità viene dal JWT verificato
-- da Supabase. L'autorizzazione viene riletta ad ogni operazione.
create or replace function public.cineteca_accesso()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('user_id', a.user_id, 'ruolo', a.ruolo, 'base', a.base)
  from cineteca_privato.accessi a
  join auth.users u on u.id = a.user_id
  where a.user_id = auth.uid() and u.email_confirmed_at is not null
    and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
$$;
revoke all on function public.cineteca_accesso() from public, anon, authenticated;
grant execute on function public.cineteca_accesso() to authenticated;

-- Il controllo restrittivo rimane obbligatorio anche in presenza di altre
-- policy permissive. Nessun permesso di cancellazione dal client.
drop policy if exists cineteca_accesso_obbligatorio on public.cineteca_profili;
create policy cineteca_accesso_obbligatorio on public.cineteca_profili
  as restrictive for all to authenticated
  using (user_id = (select auth.uid()) and (select public.cineteca_accesso()) is not null)
  with check (user_id = (select auth.uid()) and (select public.cineteca_accesso()) is not null);
drop policy if exists cineteca_riga_personale on public.cineteca_profili;
create policy cineteca_riga_personale on public.cineteca_profili
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function cineteca_privato.versiona()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end $$;
revoke all on function cineteca_privato.versiona() from public, anon, authenticated;
drop trigger if exists cineteca_versiona on public.cineteca_profili;
create trigger cineteca_versiona before update on public.cineteca_profili
  for each row execute function cineteca_privato.versiona();

notify pgrst, 'reload schema';
commit;

-- Dopo aver invitato e confermato il tuo account (Authentication > Users),
-- sostituisci UID_TITOLARE con il tuo User UID ed esegui:
-- insert into cineteca_privato.accessi (ruolo, user_id) values ('titolare', 'UID_TITOLARE'::uuid);
