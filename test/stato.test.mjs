import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const js = name => readFileSync(new URL('../js/'+name+'.js', import.meta.url),'utf8');
async function dispositivo(uid, locale = new Map()) {
  const d = runInNewContext(['programmazione','store','sincronizza'].map(js).join('\n')+'\n;({Store,sincronizza})', {
    localStorage:{getItem:k=>locale.get(k), setItem:(k,v)=>locale.set(k,v)},
    fetch:async()=>({ok:true,json:async()=>({movies:[]})})
  });
  await d.Store.init(uid);
  return d;
}

test('Cinema, rewatch, voto di coppia e annulla conservano lo stato anche al riavvio', async()=>{
  const locale = new Map();
  const {Store:s} = await dispositivo('a',locale);
  const film = {tmdbId:42,title:'Test'};
  const id = s.aggiungi(film,'cinema');
  s.toggleSeen(id);
  s.toggleRewatch(id);
  s.setNote(id,'nota');
  s.setRating(id,4);
  assert.equal(s.byId(id).lista,'casa');
  const {updatedAt,...prima} = s.userState(id);
  s.aggiungi(film,'visto');
  assert.equal(s.userState(id).rewatch,false);
  s.setRating(id,1);
  s.disfaAggiunta(id);
  const {updatedAt:dopo,...utente} = (await dispositivo('a',locale)).Store.userState(id);
  assert.ok(dopo > updatedAt);
  assert.deepEqual(utente,prima);
  assert.equal((await dispositivo('b',locale)).Store.haFilm(42),false);
  s.toggleSeen(id);
  assert.equal(s.userState(id).rewatch,false);
  s.scarta(7);
  s.disfaAggiunta(s.aggiungi({tmdbId:7},'casa'));
  assert.ok(s.scartato(7) && !s.haFilm(7));
});

test('Due dispositivi sincronizzano anche il solo swipe e il suo annullamento',async()=>{
  let data = {movies:{}};
  const sb = {from:()=>({
    select(){return this}, eq(k,v){if(k==='user_id') assert.equal(v,'a');return this},
    update(row){data=row.data;return this}, maybeSingle:()=>({data:{data,updated_at:1}})
  })};
  const a = await dispositivo('a'), b = await dispositivo('a');
  const sync = d => d.sincronizza(sb,'a',()=>true,d.Store.fondi);
  a.Store.segnaSwipe(1,'salta');
  await sync(a); await sync(b);
  assert.equal(b.Store.esitoSwipe(1),'salta');
  b.Store.annullaSwipe(1);
  await sync(b); await sync(a);
  assert.equal(a.Store.esitoSwipe(1),null);
});

test('Rinvio sincronizzato per 90 giorni, annullabile e indipendente dagli scarti',async()=>{
  const {Store:a} = await dispositivo('a'), {Store:b} = await dispositivo('a');
  const id = a.aggiungi({tmdbId:71,title:'Test'},'casa');
  a.rinviaConsiglio(71);
  b.fondi(a.stato());
  const fine = b.stato().rinvii[71].quando + 90*86400000;
  assert.ok(b.rinviato(71,fine-1) && !b.rinviato(71,fine));
  assert.ok(!b.scartato(71) && b.haFilm(71));
  b.rinviaConsiglio(71,false);
  a.fondi(b.stato());
  assert.equal(a.rinviato(71),false);
  a.aggiungi({tmdbId:71},'visto',5);
  assert.equal(a.byId(id).user.myRating,5);
  a.disfaAggiunta(id);
  assert.equal(a.byId(id).user.seen,false);
});

test('Il profilo Apple TV esistente conserva la selezione del piano',async()=>{
  const {Store:s} = await dispositivo('a');
  s.salvaProfilo({servizi:['Apple TV','Netflix']});
  assert.equal(s.profilo().servizi.join(','),'Apple TV+,Netflix');
});
