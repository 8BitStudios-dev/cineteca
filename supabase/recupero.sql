-- Solo il backend può chiedere l'invio. Il destinatario non arriva dal browser.
create table if not exists cineteca_privato.ultimo_recupero (
  user_id uuid primary key references auth.users(id) on delete cascade,
  richiesto timestamptz not null
);
alter table cineteca_privato.ultimo_recupero enable row level security;
revoke all on cineteca_privato.ultimo_recupero from public, anon, authenticated;

create or replace function public.cineteca_destinatario_recupero()
returns table (destinazione text, account_email text, titolare uuid)
language sql security definer set search_path = '' as $$
  with candidato as (
    select a.user_id, e.email::text as destinazione, u.email::text as account_email
    from cineteca_privato.accessi a
    join cineteca_privato.email_precedente e on e.user_id=a.user_id
    join auth.users u on u.id=a.user_id
    where a.ruolo='titolare' and u.email='accesso@cineteca.invalid'
      and e.email not like '%.invalid' and u.email_confirmed_at is not null
  ), richiesta as (
    insert into cineteca_privato.ultimo_recupero as r(user_id,richiesto)
    select c.user_id,now() from candidato c
    on conflict (user_id) do update set richiesto=now()
      where r.richiesto < now()-interval '10 minutes'
    returning user_id
  )
  select c.destinazione,c.account_email,c.user_id from candidato c join richiesta using(user_id);
$$;
revoke all on function public.cineteca_destinatario_recupero() from public, anon, authenticated;
grant execute on function public.cineteca_destinatario_recupero() to service_role;

-- Richiesta assistita senza token o indirizzi nel registro.
create table if not exists cineteca_privato.assistenza_recupero (
  unica boolean primary key default true check (unica),
  richiesta timestamptz not null default now()
);
alter table cineteca_privato.assistenza_recupero enable row level security;
revoke all on cineteca_privato.assistenza_recupero from public, anon, authenticated;
create or replace function public.cineteca_richiedi_assistenza()
returns void language sql security definer set search_path = '' as $$
  insert into cineteca_privato.assistenza_recupero as a(unica) values (true)
  on conflict (unica) do update set richiesta=now()
    where a.richiesta < now()-interval '10 minutes';
$$;
revoke all on function public.cineteca_richiedi_assistenza() from public,anon,authenticated;
grant execute on function public.cineteca_richiedi_assistenza() to service_role;
