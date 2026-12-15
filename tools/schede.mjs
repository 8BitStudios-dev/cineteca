#!/usr/bin/env node
/* Prepara le schede mancanti del catalogo condiviso, senza leggere profili. */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUANTI = 20;   // per mattina: la routine deve finire in tempi umani
const catalogo = JSON.parse(await readFile(join(ROOT, 'data', 'movies.json'), 'utf8'));
const movies = catalogo.movies;

let schede = {};
try { schede = JSON.parse(await readFile(join(ROOT, 'data', 'schede.json'), 'utf8')); } catch { /* prima volta */ }

/* Chi aspetta una scheda: chi non ce l'ha, o ce l'ha scritta con
   dati che nel frattempo sono cambiati (trama arrivata dopo). */
const impronta = m => `${m.title}|${(m.plot || '').length}|${m.director || ''}`;
const daFare = movies
  .filter(m => !schede[m.id] || schede[m.id].impronta !== impronta(m) || !Array.isArray(schede[m.id].dopo))
  .sort((a, b) => (b.release || '').localeCompare(a.release || ''))
  .slice(0, QUANTI)
  .map(m => ({
    id: m.id, tmdbId: m.tmdbId || null, imdbId: m.imdbId || null,
    titolo: m.title, titoloOriginale: m.originalTitle || null,
    anno: (m.release || '').slice(0, 4) || null, uscitaItalia: m.release || null,
    regia: m.director || null, generi: m.genres || [], paesi: m.countries || [],
    durata: m.runtime || null, tagline: m.tagline || null,
    cast: (m.castDetail || []).slice(0, 8).map(c => c.character ? `${c.name} (${c.character})` : c.name),
    tramaTmdb: m.plot || null,
    impronta: impronta(m)
  }));

await writeFile(join(ROOT, 'data', 'da-redigere.json'), JSON.stringify({
  preparato: new Date().toISOString(),
  film: daFare
}, null, 2) + '\n');

/* Le schede di film usciti dal catalogo non servono più. */
const vivi = new Set(movies.map(m => m.id));
const potate = Object.fromEntries(Object.entries(schede).filter(([id]) => vivi.has(id)));
if (Object.keys(potate).length !== Object.keys(schede).length)
  await writeFile(join(ROOT, 'data', 'schede.json'), JSON.stringify(potate, null, 2) + '\n');

console.log(`✅ data/da-redigere.json — ${daFare.length} film da redigere (${Object.keys(potate).length} schede già scritte, ${movies.length} film in catalogo).`);
daFare.slice(0, 6).forEach(f => console.log(`   · ${f.titolo}${f.tramaTmdb ? '' : ' — SENZA TRAMA'}`));
