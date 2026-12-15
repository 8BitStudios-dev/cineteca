#!/usr/bin/env node
/* Solo per il catalogo comune. Le scelte personali si fanno nell'app. */
import { readFile, writeFile } from 'node:fs/promises';

const seedPath = new URL('../data/seed.json', import.meta.url);
const seed = JSON.parse(await readFile(seedPath, 'utf8'));
const tmdbId = Number(process.argv[2]);
const title = process.argv[3]?.trim();
if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !title) {
  throw Error('Uso: node tools/importa.mjs <tmdbId verificato> "Titolo italiano"');
}
const id = `tmdb-${tmdbId}`;
const catalogo = JSON.parse(await readFile(new URL('../data/movies.json', import.meta.url), 'utf8'));
if ([...catalogo.movies, ...seed.movies].some(m => m.tmdbId === tmdbId || m.id === id)) {
  console.log('Film già nel catalogo');
} else {
  seed.movies.push({id, tmdbId, title, lista: null, genres: [], countries: [], cast: []});
  seed.movies.sort((a,b) => a.id.localeCompare(b.id));
  await writeFile(seedPath, JSON.stringify(seed, null, 2) + '\n');
}
