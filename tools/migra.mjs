/** Genera localmente la migrazione V2 senza scrivere dati personali nel repo. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ref = process.argv[2];
if (!/^[0-9a-f]{7,40}$/i.test(ref || '')) throw Error('Uso: node tools/migra.mjs <commit V1>');
const fonte = execFileSync('git', ['show', ref + ':data/movies.json'], {
  cwd: new URL('../', import.meta.url), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024
});
const { movies } = JSON.parse(fonte);
const base = Object.create(null);
for (const { id, lista, rivedere } of movies) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id) || base[id] ||
      !['visto','casa','cinema'].includes(lista)) throw Error('Verificare ID e liste del catalogo V1');
  base[id] = { lista, rivedere: Boolean(rivedere) };
}
if (!movies.length) throw Error('Archivio V1 vuoto');
const modello = readFileSync(new URL('../supabase/cineteca.sql', import.meta.url), 'utf8');
const sql = modello.replace('BASE_PRIVATA', JSON.stringify(base));
const percorso = join(tmpdir(), 'attiva-cineteca.sql');
writeFileSync(percorso, sql, { mode: 0o600, flag:'wx' });
console.log('File privato generato in', percorso, '·', movies.length, 'titoli. Non pubblicare.');
