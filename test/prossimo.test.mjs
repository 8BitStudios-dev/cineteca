import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../js/prossimo.js', import.meta.url), 'utf8');
const film = (tmdbId, genere, extra={}) => ({
  tmdbId, title:'Film '+tmdbId, genres:[genere], ...extra
});
async function render(libreria, mazzo, sala=[], streaming=[], scarti=[]) {
  const catalogo = () => [];
  const p = runInNewContext(script+'; Prossimo', {
    document:{addEventListener(){},getElementById(){}},
    Store:{subscribe(){},all:()=>libreria,profilo:()=>({generi:[],servizi:['Max']}),
      catalogo,esitoSwipe(){},rinviato:()=>false,scartato:id=>scarti.includes(id), statoSale:()=> 'in-sala'},
    Swipe:{carica:async()=>[],tutti:()=>mazzo,critica:()=>''},
    Uscite:{inSala:async()=>sala,catalogo},Streaming:{novita:async()=>streaming,catalogo},
    Divano:{offerte(){},logo:()=>''},
    F:{esc:x=>x,mediaVoti:f=>f.voto ?? 70,stelleGradimento:n=>n===5?1:-1,
      genereTrama:()=>'',linkTrailer:()=>'',bottoneDivano:()=>''}
  });
  await new Promise(resolve=>p.sezione(resolve));
  return p.sezione(()=>{});
}
const visto = (id,g,v,seenAt) => film(id,g,{user:{seen:true,myRating:v,seenAt}});
test('Preferisce le affinità recenti e spiega il voto',async()=>{
  const html = await render([visto(1,'A',5,'2001-01-01'),visto(2,'B',5,new Date().toISOString()),visto(3,'C',1)],
    [film(4,'A'),film(5,'B'),film(6,'C',{voto:95})]);
  assert.match(html,/Come «Film 2» · ★★★★★/);
  assert.ok(html.indexOf('Film 5') < html.indexOf('Film 4'));
  assert.ok(!html.includes('Film 6'));
});
test('Deduplica le fonti, rispetta gli scarti e apre i salvati',async()=>{
  const f = film(10,'A',{servizi:['Max']});
  const html = await render([visto(1,'A',5),visto(2,'B',5),visto(3,'C',1),film(7,'A',{id:'sette',lista:'casa',user:{seen:false}})],
    [f,film(8,'A')],[f],[f,film(9,'B',{servizi:['Max']})],[8]);
  assert.equal(html.match(/Film 10/g).length,1);
  assert.ok(!html.includes('Film 8'));
  assert.match(html,/data-open="sette"/);
  assert.match(html,/Da recuperare[\s\S]*Film 7[\s\S]*Novità Streaming[\s\S]*Film 9[\s\S]*Ora al cinema[\s\S]*Film 10/);
});
