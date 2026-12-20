import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const js = name=>readFileSync(new URL('../js/'+name+'.js',import.meta.url),'utf8');
const elemento = {addEventListener(){},click(){},remove(){}};
const {Detail,Programmazione} = runInNewContext(js('programmazione')+js('detail').replace('return { open,','return { inSala, open,')+';({Detail,Programmazione})',{
  document:{getElementById:()=>elemento,createElement:()=>elemento,body:{append(){}},addEventListener(){}},
  Store:{permanenza:()=>null},crypto,TextEncoder,Blob,URL:{createObjectURL(){}},setTimeout(){}
});
const m = {title:'È, un film; '+ '🎬'.repeat(40),runtime:100};
test('Storico vecchio o zero sale non consentono stime',()=>{
  const righe = [0,2].map((n,i)=>({data:'2026-12-'+(20-i),conteggi:new Map([['film',n]])}));
  for (const r of [righe,righe.slice(1)]) assert.equal(Programmazione.permanenza({title:'Film'},r,'2026-12-20'),null);
  assert.match(Detail.inSala({statoCinema:'in-verifica'}),/non aggiornata/);
});
test('Promemoria rifiuta input vuoti, date passate, impossibili e ora inesistente',()=>{
  for (const [d,t] of [['',''],['2099-01-01','24:00'],['2099-02-29','12:00'],['2000-01-01','10:00'],['2099-03-29','02:30']])
    assert.equal(Detail.promemoria(m,d,t),null);
});
test('ICS Roma in UTC, UID, durata, allarmi e folding UTF-8',()=>{
  const crea = ()=>Detail.promemoria(m,'2099-07-01','20:30');
  const s = crea();
  assert.match(s,/DTSTART:20990701T183000Z\r\nDTEND:20990701T203000Z/);
  assert.match(Detail.promemoria(m,'2099-01-01','20:30'),/DTSTART:20990101T193000Z/);
  assert.notEqual(s.match(/UID:.+/)[0],crea().match(/UID:.+/)[0]);
  assert.match(s,/TRIGGER:-P1D/);
  assert.match(s,/TRIGGER:-PT3H/);
  assert.ok(s.endsWith('END:VCALENDAR\r\n') && s.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
});
