/** Verifica PostgreSQL in memoria, senza connessioni a Supabase. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
const [titolare, invitato, esterno] = [1,2,3].map(n => '00000000-0000-0000-0000-00000000000'+n);
const base = { esempio: { lista: 'cinema', rivedere: false } };
const migrazione = readFileSync(new URL('./cineteca.sql', import.meta.url), 'utf8')
  .replace('UID_TITOLARE', titolare)
  .replace('UID_INVITATO', invitato)
  .replace('BASE_PRIVATA', JSON.stringify(base));
const sessione = uid => db.exec("reset role; set role authenticated; set request.jwt.claim.sub = '"+uid+"'");
const leggi = async sql => (await db.query(sql)).rows;
const accesso = async () => (await leggi('select public.cineteca_accesso() as v'))[0].v;
const righe = () => leggi('select user_id,data from public.cineteca_profili');
const nega = async sql => assert.rejects(leggi(sql), { code: '42501' });
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz, deleted_at timestamptz, banned_until timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub', true)::uuid
    $$;
    insert into auth.users(id, email_confirmed_at) values ('${titolare}', now()), ('${invitato}', null), ('${esterno}', now());
    create table public.cineteca_states(user_id uuid primary key, data jsonb, updated_at timestamptz default now());
    grant all on public.cineteca_states to authenticated;
    insert into public.cineteca_states(user_id, data) values ('${titolare}', '{"test":1}'), ('${invitato}', '{"test":2}');
  `);
  await db.exec(migrazione);
  await db.exec('set role anon');
  await nega('select public.cineteca_accesso()');
  await nega('select * from public.cineteca_profili');
  for (const id of [invitato, esterno]) {
    await sessione(id);
    assert.equal(await accesso(), null);
    assert.deepEqual(await righe(), []);
    await nega(`insert into public.cineteca_profili(user_id, data) values ('${id}', '{}')`);
  }
  await db.exec(`reset role; update auth.users set email_confirmed_at = now() where id = '${invitato}'`);
  await sessione(invitato);
  assert.deepEqual(await accesso(), { user_id:invitato, ruolo:'invitato', base:{} });
  assert.deepEqual(await righe(), []);
  await nega('select * from cineteca_privato.accessi');
  await nega('select * from public.cineteca_states');
  await nega(`insert into public.cineteca_profili(user_id,data) values ('${titolare}', '{}')`);
  await leggi(`insert into public.cineteca_profili(user_id,data) values ('${invitato}', '{"ok":1}') returning updated_at`);
  await nega('update public.cineteca_profili set updated_at = now()');
  await nega('delete from public.cineteca_profili');
  assert.deepEqual(await leggi(`update public.cineteca_profili set data='{}' where user_id='${titolare}' returning user_id`), []);
  await sessione(titolare);
  assert.deepEqual(await accesso(), { user_id:titolare, ruolo:'titolare', base });
  assert.deepEqual(await righe(), [{user_id:titolare, data:{test:1}}]);
  const v1 = (await leggi('select updated_at::text from public.cineteca_profili'))[0].updated_at;
  const v2 = (await leggi(`update public.cineteca_profili set data='{"test":3}' where updated_at='${v1}' returning updated_at::text`))[0].updated_at;
  assert.notEqual(v1,v2);
  assert.deepEqual(await leggi(`update public.cineteca_profili set data='{}' where updated_at='${v1}' returning user_id`), []);
  await db.exec('reset role');
  await db.exec(migrazione);
  assert.equal((await leggi('select * from public.cineteca_states')).length,2);
  await sessione(titolare);
  assert.deepEqual(await righe(), [{user_id:titolare, data:{test:3}}]);
  await sessione(invitato);
  assert.deepEqual(await righe(), [{user_id:invitato, data:{ok:1}}]);
  await db.exec("reset role; delete from cineteca_privato.accessi where ruolo='invitato'");
  await sessione(invitato);
  assert.equal(await accesso(), null);
  assert.deepEqual(await righe(), []);
  console.log('OK · Importazione e riesecuzione, accesso, conferma email, isolamento RLS, scritture concorrenti e revoca');
} finally { await db.close(); }
