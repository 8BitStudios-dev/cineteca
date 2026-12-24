#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════
   classici.mjs — il mazzo dello swipe sul divano

   Raccoglie da TMDB i film usciti dal 1980 in poi, ordinati per
   numero di voti: in cima i titoli che quasi tutti hanno visto,
   in fondo quelli più di nicchia. Per ciascuno scarica regia,
   cast, generi e paesi in italiano, e poi da OMDb i voti di
   Rotten Tomatoes, Metacritic e IMDb.

   OMDb gratuito concede circa mille richieste al giorno e il
   catalogo ne usa già un centinaio: questo script ne spende al
   massimo OMDB_MAX per esecuzione, partendo dai film più noti,
   e il mazzo si completa nel giro di qualche giorno.

   Uso:  TMDB_KEY=... OMDB_KEY=... node tools/classici.mjs
   ══════════════════════════════════════════════════════════ */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'data', 'classici.json');
const API = 'https://api.themoviedb.org/3';

export const PAGINE = Number(process.env.CLASSICI_PAGINE || 145);   // 20 film a pagina
// Il mazzo per voti globali è quasi tutto americano: una seconda pesca
// prende i film di produzione italiana e li intercala, uno ogni OGNI_IT.
const PAGINE_IT = Number(process.env.CLASSICI_PAGINE_IT || 20);
const OGNI_IT = 6;
const OMDB_MAX = Number(process.env.OMDB_MAX || 650);
const RINNOVO_GIORNI = 90;          // i voti dei vecchi film cambiano poco

const PAESI = {
  'United States of America': 'USA', 'United Kingdom': 'Gran Bretagna', 'France': 'Francia',
  'Spain': 'Spagna', 'Germany': 'Germania', 'Italy': 'Italia', 'Japan': 'Giappone',
  'South Korea': 'Corea del Sud', 'China': 'Cina', 'Canada': 'Canada', 'Australia': 'Australia',
  'New Zealand': 'Nuova Zelanda', 'Ireland': 'Irlanda', 'Belgium': 'Belgio', 'Netherlands': 'Paesi Bassi',
  'Sweden': 'Svezia', 'Denmark': 'Danimarca', 'Norway': 'Norvegia', 'Mexico': 'Messico',
  'Brazil': 'Brasile', 'India': 'India', 'Argentina': 'Argentina', 'Poland': 'Polonia',
  'Switzerland': 'Svizzera', 'Finland': 'Finlandia', 'Austria': 'Austria', 'Hong Kong': 'Hong Kong',
  'Czech Republic': 'Repubblica Ceca', 'Czechia': 'Repubblica Ceca', 'Russia': 'Russia',
  'Israel': 'Israele', 'Iran': 'Iran', 'South Africa': 'Sudafrica', 'Taiwan': 'Taiwan'
};

// Inserisce gli extra nella lista principale, uno ogni `ogni` voci; i doppioni si saltano.
export function intercala(principali, extra, ogni) {
  const visti = new Set(principali);
  const coda = extra.filter(id => !visti.has(id));
  const out = [];
  principali.forEach((id, i) => {
    out.push(id);
    if ((i + 1) % ogni === 0 && coda.length) out.push(coda.shift());
  });
  return [...out, ...coda];
}

async function tmdb(path, params = {}) {
  const url = new URL(API + path);
  url.searchParams.set('api_key', process.env.TMDB_KEY);
  url.searchParams.set('language', 'it-IT');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let tentativo = 0; ; tentativo++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (res.status === 429 && tentativo < 4) { await new Promise(r => setTimeout(r, 1500 * (tentativo + 1))); continue; }
    throw new Error(`TMDB ${res.status} su ${path}`);
  }
}

export function votiOmdb(d) {
  if (!d || d.Response === 'False') return null;
  const trova = fonte => (d.Ratings || []).find(r => r.Source === fonte)?.Value;
  const perc = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
  return {
    rtScore: perc(trova('Rotten Tomatoes')),
    metascore: perc(trova('Metacritic')) ?? perc(d.Metascore),
    imdbRating: parseFloat(d.imdbRating) || null,
    imdbVotes: parseInt(String(d.imdbVotes).replace(/,/g, ''), 10) || null
  };
}

async function omdb(imdbId) {
  const url = new URL('https://www.omdbapi.com/');
  url.searchParams.set('apikey', process.env.OMDB_KEY);
  url.searchParams.set('i', imdbId);
  const res = await fetch(url);
  if (res.status === 401) throw Object.assign(new Error('Limite OMDb raggiunto'), { limite: true });
  if (!res.ok) throw new Error(`OMDb ${res.status}`);
  const d = await res.json();
  if (/limit/i.test(d.Error || '')) throw Object.assign(new Error('Limite OMDb raggiunto'), { limite: true });
  return votiOmdb(d);
}

/* I temi che i generi di TMDB non vedono, ricavati dalle parole
   chiave del film. Servono al questionario "Serata in due". */
const TEMI = {
  giudiziario: /courtroom|court case|trial|lawyer|attorney|judge|jury|prosecutor|lawsuit|wrongful conviction|legal (drama|thriller)/,
  carcere: /prison|prisoner|jail|inmate|penitentiary|death row|incarceration/,
  insegnamento: /teacher|professor|mentor|literacy|adult education|teaching|tutor/,
  'storia vera': /based on (a )?true story|biography|biographical|based on real person|true crime|based on actual events/,
  storico: /historical|period drama|\d+(st|nd|rd|th) century|world war|cold war|holocaust/,
  morale: /moral dilemma|morality|guilt|conscience|ethics|redemption|corruption/,
  psicologico: /psychological|psychology|psychiatr|mental illness|manipulation|obsession|paranoia/,
  supereroi: /superhero|marvel cinematic universe|dc extended universe|based on comic|comic book/,
  violento: /gore|brutality|massacre|torture|splatter|extreme violence|graphic violence|serial killer/,
  musical: /^musical$|musical number|song and dance|jukebox musical|stage musical|based on musical/,
  demenziale: /spoof|parody|slapstick|stoner|gross-out|raunchy|absurd humor|toilet humor/,
  famiglia: /family relationships|dysfunctional family|family drama|father son relationship|mother daughter relationship|siblings/,
  sociale: /social issues|poverty|racism|discrimination|immigration|injustice|working class|inequality|social commentary/,
  giornalismo: /journalis|reporter|newspaper|investigative/,
  politica: /politic|election|government|president|senator|conspiracy|corruption/,
  spionaggio: /spy|espionage|secret agent|kgb|mi6|cia agent/,
  catastrofico: /disaster|earthquake|tsunami|apocalypse|end of the world/,
  teen: /teen comedy|high school|teenager|coming of age|prom/,
  sdolcinato: /romantic comedy|christmas romance|holiday romance|feel-good romance|soulmates/
};
export function temi(keywords = []) {
  const nomi = keywords.map(k => String(k.name || k).toLowerCase());
  return Object.keys(TEMI).filter(t => nomi.some(n => TEMI[t].test(n)));
}

/* La prima frase della trama, o un taglio pulito: basta per una card. */
export function tramaBreve(testo, max = 200) {
  const t = String(testo || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t || null;
  const frase = t.search(/[.!?](\s|$)/);
  if (frase > 40 && frase < max) return t.slice(0, frase + 1);
  return t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

/* La scheda compatta che finisce nel JSON pubblico: niente di
   personale, solo quello che serve alla card e al consigliere. */
export function scheda(d, rango) {
  const regia = (d.credits?.crew || []).filter(c => c.job === 'Director').map(c => c.name);
  return {
    tmdbId: d.id,
    imdbId: d.imdb_id || null,
    rango,
    title: d.title,
    originalTitle: d.original_title,
    release: d.release_date || null,
    poster: d.poster_path || null,
    runtime: d.runtime || null,
    director: regia[0] || null,
    genres: (d.genres || []).map(g => g.name),
    countries: (d.production_countries || []).map(c => PAESI[c.name] || c.name),
    castDetail: (d.credits?.cast || []).slice(0, 6).map(c => ({ name: c.name })),
    tmdbRating: d.vote_average || null,
    tmdbVotes: d.vote_count || null,
    trama: tramaBreve(d.overview),
    temi: temi(d.keywords?.keywords)
  };
}

async function main() {
  if (!process.env.TMDB_KEY) { console.error('✗ TMDB_KEY mancante'); process.exit(1); }

  let vecchio = { film: [] };
  try { vecchio = JSON.parse(await readFile(FILE, 'utf8')); } catch { /* prima esecuzione */ }
  const precedenti = new Map(vecchio.film.map(f => [f.tmdbId, f]));

  // 1. L'ordine: dal più votato al più di nicchia.
  const ordine = [];
  for (let pagina = 1; pagina <= PAGINE; pagina++) {
    const { results = [], total_pages = 0 } = await tmdb('/discover/movie', {
      sort_by: 'vote_count.desc', 'primary_release_date.gte': '1980-01-01',
      'vote_count.gte': '300', include_adult: 'false', include_video: 'false', page: String(pagina)
    });
    for (const r of results) if (r.poster_path && !ordine.includes(r.id)) ordine.push(r.id);
    if (pagina >= total_pages) break;
  }
  const italiani = [];
  for (let pagina = 1; pagina <= PAGINE_IT; pagina++) {
    const { results = [], total_pages = 0 } = await tmdb('/discover/movie', {
      sort_by: 'vote_count.desc', 'primary_release_date.gte': '1980-01-01', with_origin_country: 'IT',
      'vote_count.gte': '40', include_adult: 'false', include_video: 'false', page: String(pagina)
    });
    for (const r of results) if (r.poster_path && !italiani.includes(r.id)) italiani.push(r.id);
    if (pagina >= total_pages) break;
  }
  ordine.splice(0, ordine.length, ...intercala(ordine, italiani, OGNI_IT));
  console.log(`${ordine.length} film nel mazzo, ${italiani.length} pescati fra gli italiani`);

  // 2. Le schede: solo per i film nuovi, gli altri si riusano.
  const film = [];
  for (const [i, id] of ordine.entries()) {
    const prima = precedenti.get(id);
    if (prima?.director !== undefined && prima.genres?.length && prima.temi !== undefined) { film.push({ ...prima, rango: i + 1 }); continue; }
    try {
      const d = await tmdb(`/movie/${id}`, { append_to_response: 'credits,keywords' });
      film.push({ ...scheda(d, i + 1), ...(prima ? Object.fromEntries(['votiAl', 'rtScore', 'metascore', 'imdbRating', 'imdbVotes']
        .filter(k => prima[k] !== undefined).map(k => [k, prima[k]])) : {}) });
    } catch (err) {
      console.warn(`  ✗ ${id}: ${err.message}`);
      if (prima) film.push({ ...prima, rango: i + 1 });
    }
  }

  // 3. I voti della critica, a partire dai più noti e dai più vecchi.
  if (process.env.OMDB_KEY) {
    const limite = Date.now() - RINNOVO_GIORNI * 86400000;
    const daFare = film.filter(f => f.imdbId && !(Date.parse(f.votiAl) > limite))
      .sort((a, b) => Number(Boolean(a.votiAl)) - Number(Boolean(b.votiAl)) || a.rango - b.rango);
    let chiamate = 0;
    for (const f of daFare.slice(0, OMDB_MAX)) {
      try {
        const v = await omdb(f.imdbId);
        chiamate++;
        if (v) Object.assign(f, v);
        f.votiAl = new Date().toISOString().slice(0, 10);
      } catch (err) {
        console.warn(`  ! OMDb: ${err.message}`);
        if (err.limite) break;
      }
    }
    console.log(`OMDb: ${chiamate} schede aggiornate, ${Math.max(0, daFare.length - chiamate)} in coda`);
  } else console.warn('· OMDB_KEY assente: voti della critica non aggiornati');

  // La trama intera e lo sfondo triplicavano il peso del file: resta solo la trama breve.
  for (const f of film) { delete f.voti; delete f.plot; delete f.backdrop; }
  await writeFile(FILE, JSON.stringify({ aggiornato: new Date().toISOString(), film }) + '\n');
  console.log(`✅ data/classici.json · ${film.length} film · RT ${film.filter(f => f.rtScore != null).length}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
