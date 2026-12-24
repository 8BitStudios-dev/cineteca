#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════
   streaming.mjs — i nuovi arrivi sulle piattaforme italiane

   TMDB non ha un elenco "appena arrivato su Netflix", ma sa quali
   film sono inclusi oggi in ogni abbonamento in Italia (dati
   JustWatch). Lo script fotografa ogni giorno i film più popolari
   di ciascun servizio e ricorda il primo giorno in cui ognuno è
   comparso: la differenza fra una foto e l'altra sono le novità.

   Alla prima esecuzione non c'è una foto precedente: i film già
   presenti ricevono la data di uscita come stima e il campo
   "stimato", così l'app non li spaccia per arrivi di oggi.

   Uso:  TMDB_KEY=... node tools/streaming.mjs
   ══════════════════════════════════════════════════════════ */

import { chiave } from './apple.mjs';
import originali from './apple-originals.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'data', 'streaming.json');
const API = 'https://api.themoviedb.org/3';

// Nome TMDB → nome mostrato dall'app (lo stesso usato in Divano e nel profilo).
export const SERVIZI = {
  'Netflix': 'Netflix', 'Amazon Prime Video': 'Prime Video', 'Disney Plus': 'Disney+',
  // Apple TV è il nome attuale del piano 350. Lo Store usa un altro ID.
  'Apple TV Plus': 'Apple TV+', 'Apple TV+': 'Apple TV+', 'Apple TV': 'Apple TV+', 'Now TV': 'NOW', 'NOW': 'NOW',
  'Sky Go': 'Sky Go', 'HBO Max': 'HBO Max', 'Max': 'HBO Max', 'Paramount Plus': 'Paramount+',
  'Paramount+': 'Paramount+', 'Timvision': 'Timvision', 'TimVision': 'Timvision'
};
const apple = new Set(originali);
export function ammesso(provider, film) {
  const servizio = SERVIZI[provider.provider_name];
  return Boolean(servizio) && (servizio !== 'Apple TV+' ||
    (provider.provider_id === 350 && apple.has(chiave(film.original_title || film.title))));
}
const PAGINE = 3;             // 60 film per servizio
const MEMORIA_GIORNI = 120;   // dopo, un film uscito dall'abbonamento si dimentica

async function tmdb(path, params = {}) {
  const url = new URL(API + path);
  url.searchParams.set('api_key', process.env.TMDB_KEY);
  url.searchParams.set('language', 'it-IT');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status} su ${path}`);
  return res.json();
}

/* Fonde la foto di oggi con l'archivio. Pura, così si può testare. */
export function fondi(archivio, foto, oggi, primaVolta) {
  const film = new Map((archivio.film || []).map(f => [f.tmdbId, f]));
  for (const [tmdbId, { dati, servizi }] of foto) {
    const prima = film.get(tmdbId);
    const arrivi = { ...(prima?.arrivi || {}) };
    let nuovi = 0;
    for (const s of servizi) {
      if (arrivi[s]) continue;
      arrivi[s] = primaVolta ? (dati.release && dati.release < oggi ? dati.release : oggi) : oggi;
      nuovi++;
    }
    film.set(tmdbId, {
      ...prima, ...dati, servizi: [...servizi].sort(), arrivi, vistoIl: oggi,
      // Stimato finché tutte le date vengono dalla prima foto.
      stimato: primaVolta || (prima ? Boolean(prima.stimato) && !nuovi : false)
    });
  }
  const soglia = new Date(Date.parse(oggi) - MEMORIA_GIORNI * 86400000).toISOString().slice(0, 10);
  for (const [id, f] of film) {
    if (!foto.has(id)) {
      if (f.vistoIl < soglia) film.delete(id);
      else f.servizi = [];          // non più incluso: resta in memoria per non rinascere "nuovo"
    }
  }
  return [...film.values()];
}

async function main() {
  if (!process.env.TMDB_KEY) { console.error('✗ TMDB_KEY mancante'); process.exit(1); }
  let archivio = {};
  try { archivio = JSON.parse(await readFile(FILE, 'utf8')); } catch { /* prima esecuzione */ }
  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

  const { results: fornitori = [] } = await tmdb('/watch/providers/movie', { watch_region: 'IT' });
  const servizi = fornitori.filter(p => SERVIZI[p.provider_name]);
  const foto = new Map();
  const generi = new Map((await tmdb('/genre/movie/list')).genres.map(g => [g.id, g.name]));

  for (const p of servizi) {
    for (let pagina = 1; pagina <= PAGINE; pagina++) {
      const { results = [] } = await tmdb('/discover/movie', {
        watch_region: 'IT', with_watch_providers: String(p.provider_id),
        with_watch_monetization_types: 'flatrate', sort_by: 'popularity.desc',
        'vote_count.gte': '20', include_adult: 'false', page: String(pagina)
      });
      for (const r of results) {
        if (!r.poster_path || !ammesso(p, r)) continue;
        const voce = foto.get(r.id) || { servizi: new Set(), dati: {
          tmdbId: r.id, title: r.title, originalTitle: r.original_title, release: r.release_date || null,
          poster: r.poster_path, backdrop: r.backdrop_path || null, plot: r.overview || null,
          genres: (r.genre_ids || []).map(id => generi.get(id)).filter(Boolean),
          tmdbRating: r.vote_average || null, tmdbVotes: r.vote_count || null, popularity: r.popularity || null
        } };
        voce.servizi.add(SERVIZI[p.provider_name]);
        foto.set(r.id, voce);
      }
    }
  }
  if (!foto.size) throw new Error('Nessun film trovato: non sovrascrivo l\'archivio');

  // I voti della critica si prendono dal mazzo dello swipe, se il film c'è.
  let classici = new Map();
  try {
    classici = new Map(JSON.parse(await readFile(join(ROOT, 'data', 'classici.json'), 'utf8')).film.map(f => [f.tmdbId, f]));
  } catch { /* mazzo non ancora generato */ }
  for (const voce of foto.values()) {
    const c = classici.get(voce.dati.tmdbId);
    if (c) for (const k of ['rtScore', 'metascore', 'imdbRating', 'imdbVotes', 'director', 'castDetail', 'runtime', 'countries'])
      if (c[k] != null) voce.dati[k] = c[k];
  }

  const film = fondi(archivio, foto, oggi, !archivio.aggiornato);
  await writeFile(FILE, JSON.stringify({ aggiornato: new Date().toISOString(), servizi: servizi.map(p => SERVIZI[p.provider_name]), film }) + '\n');
  console.log(`✅ data/streaming.json · ${foto.size} film inclusi oggi in ${servizi.length} servizi`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
