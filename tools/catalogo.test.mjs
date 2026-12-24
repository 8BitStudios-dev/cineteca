import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const data = file => JSON.parse(read('data/' + file));
const privateField = /^(?:filmVisti|gusti|ritratto|rivedere|scartati|riammessi|seen|watched|myRating|listaScelta|inLibreria|user_id|userId|email|visto|visti|mioVoto|dismissed|watchlist)$/i;

function validate(value, file) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert.ok(!privateField.test(key), file + ': campo personale ' + key);
    if (key === 'lista') assert.ok(child === null, file + ': lista personale');
    validate(child, file);
  }
}

test('I dati pubblicati non includono esportazioni di profili o stati personali', () => {
  for (const file of readdirSync(new URL('../data/', import.meta.url))) {
    assert.doesNotMatch(file, /^(?:lista|libreria-mia)\.json$/i);
    if (file.endsWith('.json')) validate(data(file), file);
    if (/^quiz-\d+\.json$/.test(file)) assert.equal(data(file).criterio, 'popolarita');
  }
  assert.throws(() => validate([{lista:'cinema'}], 'prova'));
  assert.throws(() => validate({film:[{seen:false}]}, 'prova'));
});

test('Il catalogo conserva gli identificatori di partenza senza indicare appartenenza', () => {
  const ids = file => {
    const { movies } = data(file);
    assert.ok(movies.length && movies.every(m => m.id && m.lista === null && !m.source));
    const set = new Set(movies.map(m => m.id));
    assert.equal(set.size, movies.length);
    return set;
  };
  assert.deepEqual(ids('movies.json'), ids('seed.json'));
});

test('I workflow editoriali non leggono Supabase e pubblicano solo file espliciti', () => {
  for (const workflow of ['aggiorna', 'rassegna', 'programmazione', 'uscite', 'mazzo']) {
    const yaml = read('.github/workflows/' + workflow + '.yml');
    assert.doesNotMatch(yaml, /SUPABASE|CINETECA_(?:EMAIL|PASSWORD)|libreria-mia|git add data\/?\s*$/im);
    assert.match(yaml, /node tools\/catalogo\.test\.mjs/);
  }
});
