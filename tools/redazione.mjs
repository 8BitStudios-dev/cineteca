/** Coda editoriale locale. Nessuna rete o scrittura. */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import '../js/freschezza.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const leggi = nome => JSON.parse(readFileSync(root + 'data/' + nome + '.json', 'utf8'));
const [azione, limite = '10'] = process.argv.slice(2);
const code = { notizie: ['da-curare','curatela'], schede: ['da-redigere','schede'], presentazioni: ['da-presentare','presentazioni'] };
const oggi = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Rome' }).format(new Date());
const testo = v => typeof v === 'string' && v.trim().length > 0;
const sezioni = ['notizia', 'approfondimento', 'curiosita', 'passato', 'scarta'];

function valida(tipo, v, r) {
  if (!v || !r) return false;
  if (tipo === 'notizie') return sezioni.includes(v.sezione) &&
    (v.sezione === 'scarta' || (testo(v.titolo) && testo(v.sommario) && typeof v.perche === 'string'));
  if (!testo(v.trama) || v.impronta !== r.impronta || v.scritta !== oggi) return false;
  if (tipo === 'presentazioni') return testo(v.contesto) && v.contesto.length <= 120;
  return testo(v.perche) && typeof v.nota === 'string' &&
    Array.isArray(v.vibes) && v.vibes.every(testo) && Array.isArray(v.dopo) &&
    v.dopo.every(d => d && testo(d.tipo) && testo(d.titolo) && testo(d.perche));
}

if (azione && azione !== 'verifica' && !Object.hasOwn(code, azione)) throw Error('Usa notizie, schede, presentazioni o verifica');
if (!/^[1-9]\d*$/.test(limite)) throw Error('Il limite deve essere un intero positivo');
if (!azione) console.log('Roma', oggi, '· ultimo cartellone', Object.keys(leggi('programmazione').storico || {}).sort().at(-1) || 'assente');
for (const [tipo, [input, output]] of Object.entries(code)) {
  if (azione && azione !== 'verifica' && azione !== tipo) continue;
  const coda = leggi(input);
  const risposte = leggi(output);
  const news = tipo === 'notizie';
  const base = azione === 'verifica' ? JSON.parse(execFileSync('git', ['show', 'HEAD:data/' + output + '.json'], { cwd:root, encoding:'utf8', maxBuffer:16*1024*1024 })) : risposte;
  const nuove = new Map();
  for (const r of coda.articoli || coda.film) {
    const k = news ? r.link : r.id;
    if (news ? (!Freschezza.valida(r.data) || base[k]) :
      (base[k]?.impronta === r.impronta && (tipo !== 'schede' || Array.isArray(base[k].dopo)))) continue;
    if (!nuove.has(k)) nuove.set(k, r);
  }
  if (azione === 'verifica') {
    let n = 0;
    for (const k of new Set([...Object.keys(base), ...Object.keys(risposte)])) {
      if (isDeepStrictEqual(base[k], risposte[k])) continue;
      if (!valida(tipo, risposte[k], nuove.get(k))) throw Error(output + ' · voce rimossa, fuori coda o non valida · ' + k);
      n++;
    }
    console.log(output, n, 'modifiche valide');
  } else if (azione) {
    console.log(JSON.stringify([...nuove.values()].slice(0, Number(limite))));
  } else console.log(tipo, nuove.size, 'da lavorare · coda del', coda.preparato);
}
