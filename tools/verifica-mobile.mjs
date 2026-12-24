// Avvia prima node tools/serve.mjs. Nessuna richiesta a Supabase o TMDB.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
let nuova = false, incompleta = false;
const server = createServer(async (req,res)=>{
  const path = req.url.split('?')[0];
  if (incompleta && path==='/js/app.js') return res.writeHead(503).end();
  const r = await fetch('http://localhost:8123'+req.url);
  res.writeHead(r.status,{'Content-Type':r.headers.get('content-type'),'Cache-Control':'no-store'});
  // Mantieni il caso di ricerca anche quando l'uscita esce dal calendario.
  if (path === '/data/uscite.json') {
    const film = await r.json();
    if (!film.some(m => m.tmdbId === 1458099))
      film.push({tmdbId:1458099,title:'Pickpocket',genres:[],release:'2027-01-21'});
    return res.end(JSON.stringify(film));
  }
  if (path === '/data/streaming.json') {
    const dati = await r.json();
    const data = giorni => new Date(Date.now()-giorni*86400000).toISOString().slice(0,10);
    dati.film.push({tmdbId:99999881,title:'Prova piattaforme',genres:[],servizi:['Netflix','Test TV'],
      arrivi:{Netflix:data(1),'Test TV':data(7)}});
    return res.end(JSON.stringify(dati));
  }
  if (nuova && ['/','/index.html','/sw.js'].includes(path))
    return res.end((await r.text()).replace(/(cineteca-v|v=)\d{12}/g,(_,p)=>p+'209912312359'));
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
try {
  const page = await browser.newPage({viewport:{width:440,height:956},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.context().route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.addInitScript(()=>{
    const profilo = {nick:'Test',avatar:'🎬',servizi:[],generi:['Dramma'],sale:[],updatedAt:'2026-01-01'};
    let data = {profilo,movies:{}};
    window.supabase = {createClient:()=>({
      auth:{onAuthStateChange:f=>f('INITIAL_SESSION',{user:{id:'test'}})},
      rpc:async()=>({data:{user_id:'test',ruolo:'invitato'}}),
      from:()=>({select(){return this},eq(){return this},update(row){data=row.data;return this},
        maybeSingle:async()=>({data:{data,updated_at:1}})})
    })};
  });
  await page.goto(origin);
  const ready = ()=>page.waitForFunction(()=>window.puoAggiornare?.());
  await ready();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  await page.click('.tab[data-status=scopri]');
  await page.waitForSelector('#uscite .uscita');
  await page.waitForSelector('#streaming .st-card');
  assert.deepEqual(await page.locator('#view-library h2:visible').allTextContents(),['Al cinema','In streaming']);
  await page.setViewportSize({width:320,height:710});
  await page.screenshot({path:'/tmp/scopri.png'});
  await page.click('#vai-streaming');
  await page.waitForFunction(()=> {
    const r=document.querySelector('#streaming h2').getBoundingClientRect();
    return r.top >= document.querySelector('.topbar').getBoundingClientRect().bottom && r.bottom < innerHeight;
  });
  await page.screenshot({path:'/tmp/stream.png'});
  const chip = page.locator('[data-st-filtro="Test TV"]');
  await chip.click();
  assert.equal(await chip.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#streaming .st-loghi').innerText(),'Test TV');
  assert.equal(await page.locator('#streaming small').innerText(),await page.evaluate(()=>
    'Arrivato '+F.dataBreve(new Date(Streaming.catalogo().find(f=>f.tmdbId===99999881).arrivi['Test TV']+'T12:00:00'))));
  await chip.click();
  await page.click('.tab[data-status=scopri]');
  const ricerca = page.locator('#q');
  for (const width of [320, 375, 440]) {
    await page.setViewportSize({width,height:956});
    await ricerca.fill('Pickpocket');
    await ricerca.press('Enter');
    assert.equal(await page.locator('#vai-streaming').isVisible(),false);
    assert.equal(await ricerca.evaluate(el=>el===document.activeElement),false);
    await page.locator('#uscite [data-aggiungi="1458099"]').first().waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await ricerca.fill('');
  }
  await page.click('[data-view=perte]');
  await page.click('[data-swipe]');
  const card = page.locator('.sw-carta:not(.is-dietro)').first();
  await card.waitFor();
  const id = Number(await card.getAttribute('data-tmdb'));
  await card.evaluate(c=>{
    c.setPointerCapture = ()=>{};
    for(const [type,x] of [['pointerdown',1],['pointermove',190],['pointercancel',190]])
      c.dispatchEvent(new PointerEvent(type,{clientX:x}));
  });
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>Store.quantiSwipe()),0);
  await page.click('[data-stella="4"]');
  await page.click('[data-sw-rivedi]');
  await page.click('[data-verso="1"]');
  await page.waitForFunction(id=>Store.byId(Store.idDiTmdb(id))?.user.rewatch,id);
  assert.equal(await page.evaluate(id=>Store.byId(Store.idDiTmdb(id)).user.myRating,id),4);
  await page.click('.sw-annulla');
  assert.equal(await page.evaluate(id=>Store.haFilm(id),id),false);
  await page.click('.sw-chiudi');
  await ready();
  await page.evaluate(()=>{
    for(const f of Store.catalogo().slice(0,5)) {
      Store.aggiungi(f,'visto');
      Store.setRating(f.id,4);
    }
    return Aggiorna.ora();
  });
  assert.match(await page.locator('.avviso').innerText(),/sincronizzazione/);
  await ready();
  await page.waitForSelector('.px-perche');
  await page.locator('.avviso').waitFor({state:'hidden'});
  assert.deepEqual(await page.locator('.px-gruppo > h3').allTextContents(),
    ['📺 Da recuperare','🍿 Novità Streaming','🎬 Ora al cinema']);
  for (const width of [320,375,440]) {
    await page.setViewportSize({width,height:956});
    assert.ok(await page.locator('.px-gruppo').evaluateAll(gruppi =>
      gruppi.every((g,i) => g.scrollWidth <= g.clientWidth && g.querySelectorAll('article').length <= [6,4,2][i])));
  }
  await page.screenshot({path:'/tmp/perte.png'});
  const proposta = page.locator('[data-px-aggiungi][data-lista=casa]').first();
  const tmdb = Number(await proposta.getAttribute('data-px-aggiungi'));
  await proposta.locator('xpath=ancestor::article').locator('h3').click();
  const aperta = page.locator('.prossimo .is-aperta');
  await aperta.locator('[data-px-visto]').click();
  assert.equal(await aperta.locator('.px-stelle button:visible').count(),5);
  assert.equal(await page.evaluate(id=>Store.haFilm(id),tmdb),false);
  await page.locator('.prossimo .st-card').nth(1).locator('h3').click();
  assert.equal(await aperta.count(),1);
  assert.equal(await page.locator('.px-stelle:visible').count(),0);
  const secondo = Number(await aperta.locator('[data-px-salta]').getAttribute('data-px-salta'));
  await aperta.locator('[data-px-visto]').click();
  await aperta.locator('[data-px-voto="4"]').click();
  await page.waitForFunction(id=>Store.byId(Store.idDiTmdb(id))?.user.myRating===4,secondo);
  await page.click('.avviso-azione');
  await proposta.locator('xpath=ancestor::article').locator('h3').click();
  await aperta.locator('[data-px-salta]').click();
  assert.ok(await page.evaluate(id=>Store.rinviato(id) && !Store.scartato(id),tmdb));
  await page.click('.avviso-azione');
  await proposta.locator('xpath=ancestor::article').locator('h3').click();
  await proposta.click();
  await page.waitForSelector('.px-perche');
  assert.equal(await page.locator(`[data-px-aggiungi="${tmdb}"][data-lista=casa]`).count(),0);
  await page.click('.avviso-azione');
  await page.waitForSelector(`[data-px-aggiungi="${tmdb}"]`,{state:'attached'});
  await ready();
  await page.evaluate(()=>{
    scrollTo(0,0);
    for(const [x,cancel] of [[225,false],[100,false],[0,true]]) {
      for(const [type,dx,dy] of [['touchstart',0,0],['touchmove',x,130],[cancel?'touchcancel':'touchend',0,0]]) {
        const touch = new Touch({identifier:1,target:document.body,clientX:dx,clientY:dy});
        document.body.dispatchEvent(new TouchEvent(type,{bubbles:true,touches:[touch]}));
      }
    }
  });
  assert.equal(await page.locator('.aggiorna-spia.is-attiva').count(),0);
  await page.evaluate(()=>{
    const film = {title:'Prova ricerca',tmdbId:99999991,genres:[],countries:[]};
    Tmdb.cerca = async()=>[film];
    Tmdb.film = async()=>film;
    CercaTmdb.mostra('Prova ricerca');
  });
  await page.locator('[data-rivedi]').evaluate(b=>b.click());
  await page.waitForFunction(()=>Store.byId('tmdb-99999991')?.user.rewatch);
  await page.evaluate(()=>Detail.open('tmdb-99999991'));
  await page.click('[data-act=rewatch]');
  assert.equal(await page.evaluate(()=>Store.byId('tmdb-99999991').user.rewatch),false);
  await page.evaluate(()=>Detail.close());
  await page.click('.avviso-azione');
  assert.equal(await page.evaluate(()=>Store.haFilm(99999991)),false);
  await ready();
  await page.evaluate(()=>{
    const id = Store.aggiungi({title:'Darkest Minds',tmdbId:445651,genres:[],countries:[],
      trama:'Dopo una malattia i sopravvissuti sviluppano superpoteri.'},'casa');
    Store.setRating(id,4);
    Store.setNote(id,'Da conservare');
    Detail.open(id);
  });
  assert.match(await page.locator('#sheet .d-plot').first().innerText(),/superpoteri/);
  await page.click('[data-act=togli-divano]');
  assert.equal(await page.evaluate(()=>Store.haFilm(445651)),false);
  await page.click('.avviso-azione');
  assert.deepEqual(await page.evaluate(()=>{
    const u=Store.byId(Store.idDiTmdb(445651)).user;
    return [u.myRating,u.note,u.seen];
  }),[4,'Da conservare',false]);
  await page.evaluate(()=>{
    Tmdb.film=async()=>({plot:'Sinossi recuperata'});
    Detail.open(Store.aggiungi({tmdbId:99999882,title:'Test senza trama',genres:[],countries:[]},'casa'));
  });
  await page.getByText('Sinossi recuperata',{exact:true}).waitFor();
  await page.evaluate(()=>Detail.close());
  await ready();
  await page.evaluate(()=>Coppia.apri());
  for(let i=0;i<8;i++) await page.click('[data-cp-risposta=tutto]');
  const voto = page.locator('[data-cp-visto]').first();
  const scelto = Number(await voto.getAttribute('data-cp-visto'));
  await page.evaluate(id=>Coppia.votaPia({tmdbId:id,title:'Test'},2),scelto);
  await voto.click();
  await page.click('[data-cp-stelle="4"]');
  await page.click('[data-cp-stelle="5"]');
  assert.equal(await page.evaluate(id=>Coppia.votoPia(id),scelto),5);
  await page.click('dialog .avviso-azione');
  assert.equal(await page.evaluate(id=>Coppia.votoPia(id),scelto),2);
  assert.equal(await page.evaluate(id=>Store.haFilm(id),scelto),false);
  await page.click('dialog header [data-cp-chiudi]');
  await ready();
  const old = await page.evaluate(()=>Aggiorna.versione());
  nuova = incompleta = true;
  await page.evaluate(()=>Aggiorna.ora());
  assert.equal(await page.evaluate(()=>Aggiorna.versione()),old);
  assert.match(await page.locator('.avviso').innerText(),/non riuscito/);
  incompleta = false;
  await Promise.all([page.waitForEvent('load'),page.evaluate(()=>Aggiorna.ora())]);
  await ready();
  assert.equal(await page.evaluate(()=>Aggiorna.versione()),'209912312359');
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(()=>typeof Store==='object');
  assert.equal(await page.evaluate(()=>Aggiorna.versione()),'209912312359');
  assert.ok(await page.evaluate(async()=> (await (await fetch('data/movies.json')).json()).movies.length>0));
  assert.deepEqual(errors,[]);
  console.log('OK mobile, swipe, annulla, sync, aggiornamento interrotto e riuscito, shell offline');
} finally {
  await browser.close();
  server.close();
}
