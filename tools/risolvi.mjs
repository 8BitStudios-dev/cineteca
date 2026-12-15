#!/usr/bin/env node
/* Cerca candidati pubblici. Uso: node tools/risolvi.mjs "Titolo" */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = await readFile(join(ROOT, '.env.local'), 'utf8');
const KEY = env.match(/^\s*TMDB_KEY\s*=\s*(.+?)\s*$/m)[1];

async function cerca(q, anno) {
  const url = new URL('https://api.themoviedb.org/3/search/movie');
  url.searchParams.set('api_key', KEY);
  url.searchParams.set('language', 'it-IT');
  url.searchParams.set('query', q);
  if (anno) url.searchParams.set('primary_release_year', anno);
  const r = await fetch(url);
  return (await r.json()).results || [];
}

for (const q of process.argv.slice(2)) {
  const res = await cerca(q);
  console.log(`\n■ ${q}`);
  if (!res.length) { console.log('   nessun risultato'); continue; }
  res.slice(0, 4).forEach((m, i) =>
    console.log(`   ${i === 0 ? '→' : ' '} ${m.id} | ${m.title} / ${m.original_title} | ${m.release_date || 'senza data'} | pop ${Math.round(m.popularity)}`));
}
