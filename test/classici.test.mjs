import test from 'node:test';
import assert from 'node:assert/strict';
import { temi, tramaBreve, scheda } from '../tools/classici.mjs';

test('temi dalle parole chiave', () => {
  assert.deepEqual(temi([{ name: 'courtroom' }, { name: 'prison' }]), ['giudiziario', 'carcere']);
  assert.deepEqual(temi([{ name: 'musical' }, { name: 'parody' }]), ['musical', 'demenziale']);
  assert.deepEqual(temi([{ name: 'music' }]), []);
  assert.deepEqual(temi(), []);
});

test('trama breve', () => {
  assert.equal(tramaBreve(''), null);
  assert.equal(tramaBreve('Breve.'), 'Breve.');
  const lunga = 'Un avvocato di provincia accetta una causa impossibile contro un colosso chimico. ' + 'Poi '.repeat(80);
  assert.equal(tramaBreve(lunga), 'Un avvocato di provincia accetta una causa impossibile contro un colosso chimico.');
});

test('la scheda porta trama e temi', () => {
  const s = scheda({ id: 1, title: 'X', overview: 'Una storia.', keywords: { keywords: [{ name: 'based on true story' }] } }, 1);
  assert.equal(s.trama, 'Una storia.');
  assert.deepEqual(s.temi, ['storia vera']);
});

test('temi nuovi del questionario', () => {
  assert.deepEqual(temi([{ name: 'investigative journalism' }, { name: 'espionage' }]), ['giornalismo', 'spionaggio']);
  assert.deepEqual(temi([{ name: 'high school' }, { name: 'romantic comedy' }]), ['teen', 'sdolcinato']);
});

test('intercala mette un italiano ogni N film e salta i doppioni', async () => {
  const { intercala } = await import('../tools/classici.mjs');
  assert.deepEqual(intercala([1, 2, 3, 4], [9, 2, 8, 7], 2), [1, 2, 9, 3, 4, 8, 7]);
  assert.deepEqual(intercala([], [5], 3), [5]);
});
