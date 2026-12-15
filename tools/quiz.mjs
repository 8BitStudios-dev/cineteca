#!/usr/bin/env node
/* Titoli italiani ordinati per rilevanza generale. Uso: node tools/quiz.mjs [anno] [quanti] */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANNO = Number(process.argv[2]) || 2025;
const QUANTI = Number(process.argv[3]) || 60;

const env = await readFile(join(ROOT, '.env.local'), 'utf8');
const KEY = env.match(/^\s*TMDB_KEY\s*=\s*(.+?)\s*$/m)[1];

async function tmdb(path, params = {}, tentativi = 3) {
  const url = new URL('https://api.themoviedb.org/3' + path);
  url.searchParams.set('api_key', KEY);
  url.searchParams.set('language', 'it-IT');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  for (let i = 1; i <= tentativi; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (err) {
      // La rete cade: aspetto un po' di più a ogni giro invece di arrendermi.
      if (i === tentativi) throw err;
      await new Promise(r => setTimeout(r, 800 * i));
    }
  }
}

/* ── i candidati: usciti in sala in Italia quell'anno ── */
const candidati = new Map();
for (let pagina = 1; pagina <= 6; pagina++) {
  const d = await tmdb('/discover/movie', {
    'primary_release_date.gte': `${ANNO}-01-01`,
    'primary_release_date.lte': `${ANNO}-12-31`,
    region: 'IT',
    with_release_type: '3|2',          // sala e uscita limitata, niente streaming diretto
    sort_by: 'popularity.desc',
    'vote_count.gte': 40,
    include_adult: 'false',
    page: pagina
  });
  for (const f of d.results || []) candidati.set(f.id, f);
  if (pagina >= (d.total_pages || 1)) break;
}

const GENERI = await tmdb('/genre/movie/list');
const nomeGenere = Object.fromEntries((GENERI.genres || []).map(g => [g.id, g.name]));

const valutati = [...candidati.values()].map(f => {
  const generi = (f.genre_ids || []).map(id => nomeGenere[id]).filter(Boolean);
  const richiamo = Math.log10((f.vote_count || 1) + 1) * 6 + (f.popularity || 0) / 40;
  return { f, generi, punti: richiamo };
}).sort((a, b) => b.punti - a.punti).slice(0, QUANTI);

/* ── uscita ──────────────────────────────────────────── */
const righe = valutati.map((v, i) => ({
  n: i + 1,
  tmdbId: v.f.id,
  titolo: v.f.title,
  originale: v.f.original_title !== v.f.title ? v.f.original_title : null,
  uscita: v.f.release_date || null,
  generi: v.generi,
  voto: v.f.vote_average ? Number(v.f.vote_average.toFixed(1)) : null
}));

await writeFile(join(ROOT, 'data', `quiz-${ANNO}.json`), JSON.stringify({ anno: ANNO, criterio: 'popolarita', film: righe }, null, 2) + '\n');

console.log(`\n═══ USCITI AL CINEMA IN ITALIA NEL ${ANNO} — ${righe.length} titoli ═══`);
righe.forEach(r => {
  const mese = r.uscita ? r.uscita.slice(5, 7) : '??';
  console.log(`${String(r.n).padStart(2)}. ${r.titolo}${r.originale ? ` (${r.originale})` : ''}`
    + `  ·  ${mese}/${ANNO}  ·  ${r.generi.slice(0, 2).join('/')}${r.voto ? `  ·  ${r.voto}` : ''}`);
});
console.log(`\nElenco salvato in data/quiz-${ANNO}.json`);
