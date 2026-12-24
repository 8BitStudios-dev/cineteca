import test from 'node:test';
import assert from 'node:assert/strict';
import { fondi } from '../tools/streaming.mjs';
import { votiOmdb, scheda } from '../tools/classici.mjs';

const foto = voci => new Map(voci.map(([id, servizi, release = '2025-01-01']) =>
  [id, { dati: { tmdbId: id, title: 'F' + id, release }, servizi: new Set(servizi) }]));

test('la prima foto stima gli arrivi con la data di uscita', () => {
  const [f] = fondi({}, foto([[1, ['Netflix']]]), '2026-12-18', true);
  assert.equal(f.arrivi.Netflix, '2025-01-01');
  assert.equal(f.stimato, true);
});

test('un film nuovo il giorno dopo arriva oggi', () => {
  const ieri = { film: fondi({}, foto([[1, ['Netflix']]]), '2026-12-18', true) };
  const oggi = fondi(ieri, foto([[1, ['Netflix', 'NOW']], [2, ['Prime Video']]]), '2026-12-19', false);
  const uno = oggi.find(f => f.tmdbId === 1), due = oggi.find(f => f.tmdbId === 2);
  assert.equal(uno.arrivi.NOW, '2026-12-19');
  assert.equal(uno.arrivi.Netflix, '2025-01-01');
  assert.equal(uno.stimato, false);
  assert.equal(due.arrivi['Prime Video'], '2026-12-19');
  assert.equal(due.stimato, false);
});

test('un film uscito dal catalogo resta in memoria senza servizi, poi si dimentica', () => {
  const prima = { film: fondi({}, foto([[1, ['Netflix']]]), '2026-08-01', false) };
  const dopo = fondi(prima, foto([[2, ['NOW']]]), '2026-08-10', false);
  assert.deepEqual(dopo.find(f => f.tmdbId === 1).servizi, []);
  const molto = fondi({ film: dopo }, foto([[2, ['NOW']]]), '2026-12-31', false);
  assert.equal(molto.find(f => f.tmdbId === 1), undefined);
});

test('OMDb: voti estratti da Ratings', () => {
  const v = votiOmdb({ Response: 'True', imdbRating: '8.1', imdbVotes: '1,234',
    Ratings: [{ Source: 'Rotten Tomatoes', Value: '94%' }, { Source: 'Metacritic', Value: '88/100' }] });
  assert.deepEqual(v, { rtScore: 94, metascore: 88, imdbRating: 8.1, imdbVotes: 1234 });
  assert.equal(votiOmdb({ Response: 'False' }), null);
});

test('scheda compatta del mazzo', () => {
  const s = scheda({ id: 5, title: 'Titolo', release_date: '1985-07-03', genres: [{ name: 'Avventura' }],
    production_countries: [{ name: 'United States of America' }],
    credits: { crew: [{ job: 'Director', name: 'R. Zemeckis' }], cast: [{ name: 'A' }, { name: 'B' }] } }, 1);
  assert.equal(s.director, 'R. Zemeckis');
  assert.deepEqual(s.countries, ['USA']);
  assert.deepEqual(s.castDetail, [{ name: 'A' }, { name: 'B' }]);
});

test('Apple TV+ richiede sia il piano italiano sia un originale', async()=>{
  const {ammesso} = await import('../tools/streaming.mjs');
  const piano = {provider_id:350,provider_name:'Apple TV'};
  const film = {original_title:'Tenzing'};
  assert.ok(ammesso(piano,film));
  assert.ok(!ammesso({...piano,provider_id:2},film));
  assert.ok(!ammesso(piano,{original_title:'The Accountant'}));
  assert.ok(ammesso({provider_name:'Netflix'},{original_title:'The Accountant'}));
});
