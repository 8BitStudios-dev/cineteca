#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════
   enrich.mjs — arricchisce data/seed.json con i dati TMDB
   e scrive data/movies.json (il catalogo che legge l'app).

   Uso:
     1. metti la tua chiave in .env.local:   TMDB_KEY=xxxxxxxx
     2. node tools/enrich.mjs

   La chiave resta in locale: .env.local è in .gitignore e nel
   JSON finiscono solo dati pubblici (percorsi immagine, voti…).
   ══════════════════════════════════════════════════════════ */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API  = 'https://api.themoviedb.org/3';

/* ── chiavi ──────────────────────────────────────────── */
async function chiavi() {
  let env = '';
  try { env = await readFile(join(ROOT, '.env.local'), 'utf8'); } catch { /* nessun .env.local */ }
  const leggi = nome => {
    if (process.env[nome]) return process.env[nome];
    const m = env.match(new RegExp(`^\\s*${nome}\\s*=\\s*(.+?)\\s*$`, 'm'));
    return m ? m[1].replace(/^["']|["']$/g, '') : null;
  };

  const tmdb = leggi('TMDB_KEY');
  if (!tmdb) {
    console.error('✗ Chiave TMDB mancante.\n  Crea .env.local con:  TMDB_KEY=la_tua_chiave');
    process.exit(1);
  }
  return { tmdb, omdb: leggi('OMDB_KEY') };
}

let KEY, OMDB_KEY;
async function tmdb(path, params = {}) {
  const url = new URL(API + path);
  url.searchParams.set('api_key', KEY);
  url.searchParams.set('language', 'it-IT');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status} su ${path}`);
  return res.json();
}

/* ── ricerca del film ────────────────────────────────── */
async function trova(film) {
  const anno = film.release ? film.release.slice(0, 4) : undefined;
  const tentativi = [
    { q: film.originalTitle, year: anno },
    { q: film.title,         year: anno },
    { q: film.originalTitle },
    { q: film.title }
  ].filter(t => t.q);

  for (const t of tentativi) {
    const params = { query: t.q, include_adult: 'false' };
    if (t.year) params.primary_release_year = t.year;
    const { results = [] } = await tmdb('/search/movie', params);
    if (results.length) return results[0];
  }
  return null;
}

/* TMDB restituisce i paesi in inglese: traduco i più ricorrenti
   e per gli altri tengo il nome originale. */
const PAESI = {
  'United States of America': 'USA', 'United Kingdom': 'Gran Bretagna',
  'Ireland': 'Irlanda', 'France': 'Francia', 'Spain': 'Spagna', 'Germany': 'Germania',
  'Italy': 'Italia', 'Japan': 'Giappone', 'South Korea': 'Corea del Sud',
  'China': 'Cina', 'Hong Kong': 'Hong Kong', 'Canada': 'Canada', 'Australia': 'Australia',
  'New Zealand': 'Nuova Zelanda', 'United Arab Emirates': 'Emirati Arabi Uniti',
  'Belgium': 'Belgio', 'Netherlands': 'Paesi Bassi', 'Sweden': 'Svezia',
  'Denmark': 'Danimarca', 'Norway': 'Norvegia', 'Mexico': 'Messico', 'Brazil': 'Brasile',
  'India': 'India', 'Argentina': 'Argentina', 'Poland': 'Polonia', 'Switzerland': 'Svizzera',
  /* Il nome inglese lasciato passare non è solo brutto: da quando la
     cineteca ragiona sui paesi ("un paese mai visitato"), "Finland" e
     "Finlandia" diventerebbero due paesi diversi. */
  'Finland': 'Finlandia', 'Iceland': 'Islanda', 'Austria': 'Austria',
  'Portugal': 'Portogallo', 'Greece': 'Grecia', 'Turkey': 'Turchia',
  'Czech Republic': 'Repubblica Ceca', 'Czechia': 'Repubblica Ceca',
  'Hungary': 'Ungheria', 'Romania': 'Romania', 'Bulgaria': 'Bulgaria',
  'Croatia': 'Croazia', 'Serbia': 'Serbia', 'Slovenia': 'Slovenia',
  'Slovakia': 'Slovacchia', 'Estonia': 'Estonia', 'Latvia': 'Lettonia',
  'Lithuania': 'Lituania', 'Luxembourg': 'Lussemburgo', 'Ukraine': 'Ucraina',
  'Russia': 'Russia', 'Israel': 'Israele', 'Iran': 'Iran', 'Egypt': 'Egitto',
  'Morocco': 'Marocco', 'South Africa': 'Sudafrica', 'Nigeria': 'Nigeria',
  'Taiwan': 'Taiwan', 'Thailand': 'Thailandia', 'Indonesia': 'Indonesia',
  'Philippines': 'Filippine', 'Vietnam': 'Vietnam', 'Chile': 'Cile',
  'Colombia': 'Colombia', 'Peru': 'Perù', 'Uruguay': 'Uruguay'
};
const paese = nome => PAESI[nome] || nome;

/* ── OMDb: Rotten Tomatoes, Metacritic, IMDb ─────────────
   Rotten Tomatoes non espone un'API pubblica; OMDb ne riporta
   il punteggio nel campo Ratings, agganciato all'IMDb ID.
   ──────────────────────────────────────────────────────── */
async function voti(imdbId) {
  if (!OMDB_KEY || !imdbId) return {};

  const url = new URL('https://www.omdbapi.com/');
  url.searchParams.set('apikey', OMDB_KEY);
  url.searchParams.set('i', imdbId);
  url.searchParams.set('tomatoes', 'true');

  const res = await fetch(url);
  if (!res.ok) throw new Error(`OMDb ${res.status}`);
  const d = await res.json();
  if (d.Response === 'False') return {};

  const trova = fonte => (d.Ratings || []).find(r => r.Source === fonte)?.Value;
  const perc = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };

  return {
    rtScore:    perc(trova('Rotten Tomatoes')),
    metascore:  perc(trova('Metacritic')) ?? perc(d.Metascore),
    imdbRating: parseFloat(d.imdbRating) || null,
    imdbVotes:  parseInt(String(d.imdbVotes).replace(/,/g, ''), 10) || null
  };
}

/* Data di uscita in un paese, per tipo TMDB:
   1 première · 2 limitata · 3 sala · 4 digitale · 5 fisico · 6 TV.
   Una première non è un'uscita: se c'è solo quella, il paese non conta. */
const TIPI_VALIDI = [3, 2, 4, 6];

function uscitaPaese(d, paese) {
  const p = (d.release_dates?.results || []).find(r => r.iso_3166_1 === paese);
  if (!p) return null;
  for (const tipo of TIPI_VALIDI) {
    const trovata = p.release_dates.find(x => x.type === tipo);
    if (trovata) return trovata.release_date.slice(0, 10);
  }
  return null;
}

/* Vale l'italiana. Se manca si ripiega sull'americana, ma il film
   resta marchiato come "data non confermata per l'Italia": va
   ricontrollato appena TMDB pubblica quella vera. */
function decidiUscita(film, d) {
  if (film.release) return { data: film.release, fonte: 'manuale' };
  const it = uscitaPaese(d, 'IT');
  if (it) return { data: it, fonte: 'IT' };
  const us = uscitaPaese(d, 'US');
  if (us) return { data: us, fonte: 'US' };
  return { data: d.release_date || null, fonte: d.release_date ? 'globale' : null };
}

/* ── arricchimento di un singolo film ────────────────── */
async function arricchisci(film) {
  // Se l'ID è già stato verificato a mano, niente ricerca: nessun rischio di sbagliare film.
  const hit = film.tmdbId ? { id: film.tmdbId } : await trova(film);
  if (!hit) {
    console.warn(`  ? nessun risultato TMDB per "${film.title}" — tengo i dati di base`);
    return { ...film, tmdbId: null };
  }

  const d = await tmdb(`/movie/${hit.id}`, { append_to_response: 'credits,videos,release_dates,recommendations' });

  const registi = (d.credits?.crew || []).filter(c => c.job === 'Director').map(c => c.name);
  const castDetail = (d.credits?.cast || []).slice(0, 12).map(c => ({
    name: c.name, character: c.character || null, profile: c.profile_path || null
  }));

  // Un trailer YouTube batte sempre il link generico di comingsoon.
  const video = (d.videos?.results || []).find(v =>
    v.site === 'YouTube' && /trailer/i.test(v.type));
  const trailer = video ? `https://www.youtube.com/watch?v=${video.key}` : film.trailer;

  // La tagline italiana spesso manca: ripiego su quella originale.
  let tagline = d.tagline || null;
  if (!tagline) {
    try {
      const en = await tmdb(`/movie/${d.id}`, { language: 'en-US' });
      tagline = en.tagline || null;
    } catch { /* pazienza, resta senza */ }
  }

  let esterni = {};
  try {
    esterni = await voti(d.imdb_id);
  } catch (err) {
    console.warn(`    ! OMDb non raggiungibile per ${film.title}: ${err.message}`);
  }

  /* Sospetto di film sbagliato: se conosco già regista o cast dal
     catalogo e TMDB ne dà altri, la ricerca per titolo ha probabilmente
     agganciato un omonimo. È successo con "Couture", finito su un
     documentario intitolato "Couture to the Max". */
  if (!film.tmdbId) {
    const registiTmdb = registi.map(n => n.toLowerCase());
    const castTmdb = castDetail.map(c => c.name.toLowerCase());
    const dubbi = [];
    if (film.director && registiTmdb.length && !registiTmdb.includes(film.director.toLowerCase()))
      dubbi.push(`regista: catalogo "${film.director}", TMDB "${registi[0]}"`);
    if (film.cast?.length && castTmdb.length && !film.cast.some(a => castTmdb.includes(a.toLowerCase())))
      dubbi.push(`nessun attore in comune`);
    if (dubbi.length)
      console.warn(`  ⚠  ${film.title}: forse è il film sbagliato → ${dubbi.join(' · ')}`
        + `\n      verifica: https://www.themoviedb.org/movie/${d.id}`);
  }

  const uscita = decidiUscita(film, d);

  const note = [
    d.poster_path ? null : 'senza locandina',
    uscita.fonte === 'US' || uscita.fonte === 'globale' ? `⚠ data ${uscita.fonte}, non IT` : null,
    esterni.rtScore != null ? `RT ${esterni.rtScore}%` : null,
  ].filter(Boolean);
  console.log(`  ✓ ${film.title} → ${uscita.data || '?'}${note.length ? ` · ${note.join(' · ')}` : ''}`);

  return {
    ...film,
    tmdbId: d.id,
    imdbId: d.imdb_id || null,
    ...esterni,
    // I dati di base restano prioritari: TMDB riempie solo i buchi.
    release: uscita.data,
    releaseFonte: uscita.fonte,          // manuale | IT | US | globale
    releaseGlobale: d.release_date || null,
    releaseUS: uscitaPaese(d, 'US'),
    runtime:  film.runtime  || d.runtime || null,
    director: film.director || registi[0] || null,
    plot:     film.plot     || d.overview || null,
    genres:    film.genres?.length    ? film.genres    : (d.genres || []).map(g => g.name),
    countries: film.countries?.length ? film.countries : (d.production_countries || []).map(c => paese(c.name)),
    cast:      film.cast?.length      ? film.cast      : castDetail.map(c => c.name),
    trailer,
    poster:     d.poster_path   || null,
    backdrop:   d.backdrop_path || null,
    tmdbRating: d.vote_average  || null,
    tmdbVotes:  d.vote_count    || null,
    popularity: d.popularity    || null,
    budget:     d.budget  || null,
    revenue:    d.revenue || null,
    tagline,
    // Stessi metadati per ogni film. La libreria viene filtrata nel browser.
    scoperte: (d.recommendations?.results || [])
      .filter(x => x.id !== d.id && !x.adult && x.poster_path && x.vote_count >= 50)
      .slice(0, 8)
      .map(x => ({
        tmdbId: x.id, titolo: x.title, poster: x.poster_path, tipo: 'simile',
        anno: x.release_date ? Number(x.release_date.slice(0, 4)) : null,
        voto: x.vote_average || null, votanti: x.vote_count
      })),
    castDetail
  };
}

/* ── main ────────────────────────────────────────────── */
const seed = JSON.parse(await readFile(join(ROOT, 'data', 'seed.json'), 'utf8'));
({ tmdb: KEY, omdb: OMDB_KEY } = await chiavi());

if (!OMDB_KEY) console.warn('· OMDB_KEY assente: salto Rotten Tomatoes, Metacritic e IMDb.\n');
/* Catalogo precedente: su errore di rete è meglio tenere il dato
   vecchio che retrocedere ai soli campi di base. */
let precedenti = new Map();
try {
  const vecchio = JSON.parse(await readFile(join(ROOT, 'data', 'movies.json'), 'utf8'));
  precedenti = new Map(vecchio.movies.map(m => [m.id, m]));
} catch { /* prima esecuzione */ }

console.log(`Arricchisco ${seed.movies.length} film…`);
const movies = [];
for (const film of seed.movies) {
  try {
    movies.push(await arricchisci(film));
  } catch (err) {
    const vecchio = precedenti.get(film.id);
    console.warn(`  ✗ ${film.title}: ${err.message} — ${vecchio ? 'tengo i dati precedenti' : 'tengo i dati di base'}`);
    // I campi di base restano freschi, il resto viene dall'ultimo arricchimento riuscito.
    movies.push(vecchio ? { ...vecchio, ...film } : film);
  }
}

const out = { ...seed, enrichedAt: new Date().toISOString(), movies };
await writeFile(join(ROOT, 'data', 'movies.json'), JSON.stringify(out, null, 2) + '\n');

const conta = f => movies.filter(f).length;
console.log(`\n✅ data/movies.json scritto — ${movies.length} film`
  + `\n   locandine ${conta(m => m.poster)} · voti TMDB ${conta(m => m.tmdbRating)}`
  + ` · Rotten Tomatoes ${conta(m => m.rtScore != null)} · IMDb ${conta(m => m.imdbRating)}`);
