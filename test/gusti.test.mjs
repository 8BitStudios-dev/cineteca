import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function modulo(nome, funzioni, context) {
  const script = readFileSync(new URL('../js/'+nome+'.js',import.meta.url),'utf8');
  return runInNewContext(script.replace(/return \{ [^{}]+ \};\s*\}\)\(\);\s*$/, 'return { '+funzioni+' };})();')+'\n'+nome[0].toUpperCase()+nome.slice(1),context);
}
const document = {getElementById(){},addEventListener(){}};
const F = {esc:String, stelleGradimento:n=>n===5?1:-1,mediaVoti:()=>70};
const film = i=>({title:'Film '+i,tmdbId:i,genres:[],countries:[],user:{seen:true,myRating:4}});
test('Dieci quattro stelle non implicano un massimo ogni cento film',()=>{
  const lista = Array.from({length:10},(_,i)=>film(i));
  assert.match(modulo('gusti','ritratto',{F}).ritratto(lista,lista,null),/non hai ancora dato cinque/);
});
test('Pia apprende dai voti positivi e negativi',()=>{
  const Store = {profilo:()=>({votiCoppia:[{stelle:5,genres:['A']},{stelle:1,genres:['B']}]})};
  const pesi = modulo('coppia','appreso',{F,Store,document}).appreso();
  assert.ok(pesi.get('A')>0 && pesi.get('B')<0);
});
test('Consigli motivati, tetti per fonte, profilo nuovo e fonte assente',async()=>{
  let lista = [];
  const Store = {catalogo:()=>[],all:()=>lista,profilo:()=>({generi:['A']}),subscribe(){},rinviato:()=>false,scartato:()=>false,esitoSwipe:()=>null};
  const Consiglia = modulo('consiglia','perGusto',{Store,F,Divano:{offerte:()=>null}});
  const fonte = n=>Array.from({length:7},(_,i)=>({...film(n+i),metascore:65}));
  const p = modulo('prossimo','classifica,carica',{Store,F,document,Consiglia,Divano:{offerte:()=>null},
    Uscite:{catalogo:()=>[],inSala:async()=>fonte(10)},Streaming:{catalogo:()=>[],novita:async()=>{throw Error()}},
    Swipe:{carica:async()=>[],tutti:()=>fonte(20)}});
  await new Promise(resolve=>p.carica(resolve));
  assert.equal(p.classifica().length,0);
  lista = [film(10),film(2),film(3)];
  const risultati = p.classifica();
  assert.equal(risultati.length,8);
  assert.equal(risultati.filter(x=>x.fonte==='sala').length,2);
  assert.ok(risultati.every(x=>x.f.tmdbId!==10 && x.motivo.includes('70')));
  assert.match(Consiglia.perGusto([{genres:['A']}])[0].motivi[0],/generi/);
});

test('Il ritratto distingue frequenza e gradimento anche oltre duemila voti',()=>{
  const lista = Array.from({length:2100},(_,i)=>({...film(i),genres:[i<2000?'Frequente':'Preferito'],
    user:{seen:true,myRating:i<2000?2:5}}));
  const html = modulo('gusti','ritratto',{F}).ritratto(lista,lista,null);
  assert.match(html,/2100/);
  assert.match(html,/Preferito<\/b> \(5,0 su 5, 100 voti\)/);
});
