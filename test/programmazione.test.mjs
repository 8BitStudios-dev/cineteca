import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const [programmazioneJS, storeJS] = await Promise.all(
  ['programmazione', 'store'].map(nome =>
    readFile(new URL(`../js/${nome}.js`, import.meta.url), 'utf8'))
);

function browser({ movies = [], sale = {}, stato = { schema: 2, movies: {} } } = {}) {
  let oggi = '2026-12-09T12:00:00Z';
  let datiSale = { sale };
  let salvataggi = 0;
  const contesto = vm.createContext({
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [oggi])); }
    },
    fetch: async url => {
      if (url.startsWith('data/programmazione.json') && !datiSale) throw new Error('Offline');
      return { ok: true, json: async () => url.startsWith('data/programmazione.json') ? datiSale : { movies } };
    },
    localStorage: {
      getItem: () => JSON.stringify(stato),
      setItem: () => { salvataggi++; }
    }
  });
  const { Programmazione, Store } = vm.runInContext(
    `${programmazioneJS}\n${storeJS}\n({ Programmazione, Store });`, contesto
  );
  return {
    Programmazione, Store,
    salvataggi: () => salvataggi,
    cambiaOra: data => { oggi = data; },
    cambiaDati: dati => { datiSale = dati; }
  };
}

test('Cinema dipende dalle sale monitorate e dalle date future, anche oltre i 70 giorni', () => {
  const { Programmazione } = browser();
  const indice = Programmazione.indicizza({ sale: {
    'uci-bicocca': [{ titolo: 'Città di notte', finoAl: '2026-12-09' }],
    'the-space-vimercate': [{ titolo: 'The Sequel', finoAl: '2026-12-11' }],
    'notorious-merlata': [{ titolo: 'Evento', finoAl: '2026-12-08' }],
    'notorious-sesto': [{ titolo: 'Ritorno', finoAl: '2026-12-09' }],
    altrove: [{ titolo: 'Altrove', finoAl: '2026-12-10' }]
  } });
  assert.equal(Programmazione.stato({ title: 'CITTA: di notte', release: '2026-01-01' }, indice), 'in-sala');
  assert.equal(Programmazione.stato({ title: 'Il seguito', originalTitle: 'The Sequel' }, indice), 'in-sala');
  assert.equal(Programmazione.stato({ title: 'Ritorno' }, indice), 'in-sala');
  assert.equal(Programmazione.stato({ title: 'Evento', release: '2026-12-07' }, indice), null);
  assert.equal(Programmazione.stato({ title: 'Altrove', release: '2026-12-09' }, indice), null);
  assert.equal(Programmazione.stato({ title: 'In arrivo', release: '2026-12-10' }, indice), 'in-uscita');
  assert.equal(Programmazione.stato({ title: 'Senza data' }, indice), null);
});

test('Il passaggio a Da vedere è automatico e non altera i record sincronizzati', async () => {
  const personale = { seen: false, fav: true, myRating: 4, note: 'nota', listaScelta: 'cinema', updatedAt: '2026-12-08' };
  const b = browser({
    movies: [
      { id: 'm', title: 'Film', lista: 'cinema', release: '2026-12-05' },
      { id: 'v', title: 'Già visto', lista: 'cinema', release: '2026-12-01' },
      { id: 'r', title: 'Rimosso', lista: 'cinema', release: '2026-12-01' }
    ],
    sale: { 'uci-bicocca': [{ titolo: 'Film', finoAl: '2026-12-09' }, { titolo: 'Extra', finoAl: '2026-12-09' }] },
    stato: { schema: 2, movies: { m: personale, v: { seen: true }, r: { rimosso: true } },
      extra: { 'tmdb-1': { id: 'tmdb-1', title: 'Extra', lista: 'cinema' } } }
  });
  const { Store } = b;
  await Store.init("test", {m:{lista:"cinema"},v:{lista:"cinema"},r:{lista:"cinema"}});
  const prima = JSON.stringify(Store.stato());
  assert.equal(Store.byId('m').lista, 'cinema');
  assert.equal(Store.byId('tmdb-1').lista, 'cinema');
  assert.equal(Store.all().some(film => film.id === 'r'), false);

  b.cambiaDati(null);
  await Store.refresh();
  assert.equal(Store.byId('m').lista, 'cinema');
  b.cambiaOra('2026-12-09T23:00:00Z');
  assert.equal(Store.byId('m').lista, 'cinema');
  assert.equal(Store.byId('m').statoCinema, 'in-verifica');
  assert.equal(Store.byId('m').avvisoSale, null);
  assert.equal(Store.byId('tmdb-1').lista, 'cinema');
  assert.equal(JSON.stringify(Store.stato()), prima);
  b.cambiaDati({ sale: { 'uci-bicocca': [{ titolo: 'Altro', finoAl: '2026-12-10' }] } });
  await Store.refresh();
  assert.equal(Store.byId('m').lista, 'casa');
  assert.equal(Store.byId('tmdb-1').lista, 'casa');
  assert.equal(Store.byId('v').user.seen, true);
  assert.equal(Store.byId('v').lista, 'cinema');
  assert.equal(JSON.stringify(Store.stato()), prima);
  assert.equal(b.salvataggi(), 0);

  b.cambiaDati({ sale: { 'notorious-sesto': [{ titolo: 'Film', finoAl: '2026-12-11' }] } });
  await Store.refresh();
  assert.equal(Store.byId('m').lista, 'cinema');
  Store.fondi({ movies: { m: { ...personale, listaScelta: 'casa', updatedAt: '2026-12-10' } } });
  assert.equal(Store.byId('m').lista, 'casa');
  assert.equal(Store.byId('m').user.note, 'nota');
  Store.toggleSeen('m');
  assert.equal(Store.byId('m').user.seen, true);
});

test('Ultima occasione solo con un calo osservato; uscita solo con cartellone aggiornato', () => {
  const { Programmazione: p } = browser();
  const film = { title: 'Film' };
  const serie = p.storia({ storico: {
    '2026-12-08': { Film: 3 }, '2026-12-09': { Film: 1 }
  } });
  assert.equal(p.avviso(film, serie, '2026-12-09').tipo, 'ultima');
  assert.equal(p.avviso(film, serie, '2026-12-10'), null);
  const fuori = p.storia({ storico: { '2026-12-09': { Film: 1 }, '2026-12-10': {} } });
  assert.equal(p.avviso(film, fuori, '2026-12-10').data, '2026-12-09');
  assert.equal(p.avviso({ title: 'Altro' }, fuori, '2026-12-10'), null);
});

test('Una ripresa senza novità non richiede un ridisegno, anche offline nelle sale', async () => {
  const movies = [{ id: '1', title: 'Evento', lista: 'cinema' }];
  const { Store, cambiaDati, salvataggi } = browser({ movies });
  await Store.init("test");
  const prima = salvataggi();
  assert.equal((await Store.refresh()).cambiato, false);
  cambiaDati({ sale: { 'uci-bicocca': [{ titolo: 'Evento', finoAl: '2026-12-11' }] } });
  assert.equal((await Store.refresh()).cambiato, true);
  cambiaDati(null);
  assert.equal((await Store.refresh()).cambiato, false);
  assert.equal(Store.inProgrammazione(movies[0]), true);
  movies[0].title = 'Nuovo titolo';
  assert.equal((await Store.refresh()).cambiato, true);
  assert.equal((await Store.refresh()).cambiato, false);
  assert.equal(salvataggi(), prima);
});

test('Le aggiunte e gli annullamenti sopravvivono allo scambio tra due browser', async () => {
  const a = browser().Store, b = browser().Store;
  await Promise.all([a.init('m'), b.init('m')]);
  const id = a.aggiungi({ tmdbId: 808, title: 'Shrek' }, 'cinema');
  b.aggiungi({ tmdbId: 1408208, title: 'Exit 8' }, 'cinema');
  a.fondi(b.stato());
  b.fondi(a.stato());
  assert.equal(b.all().length, 2);
  assert.equal(b.userState(id).seen, false);
  a.disfaAggiunta(id);
  a.fondi(b.stato());
  b.fondi(a.stato());
  assert.equal(a.haFilm(808), false);
  assert.equal(b.haFilm(808), false);
  assert.equal(b.haFilm(1408208), true);
  a.scarta(808);
  b.fondi(a.stato());
  b.riammetti(808);
  b.fondi(a.stato());
  assert.equal(b.scartato(808), false);
});

test('Timeline con date italiane e cambio di anno', async () => {
  const codice = await readFile(new URL('../js/format.js', import.meta.url), 'utf8');
  const F = vm.runInNewContext(codice + '\nF');
  assert.equal(F.distanza('2027-03-12', '2026-12-12'), 'Tra 3 mesi');
  assert.equal(F.distanza('2027-01-01', '2026-12-31'), 'Domani');
  assert.equal(F.distanza(null, '2026-12-12'), '');
});

test('Supabase rilegge una modifica concorrente prima di salvare e mantiene i voti', async () => {
  const Store = browser().Store;
  await Store.init("test");
  Store.aggiungi({ tmdbId: 808, title: 'Shrek' }, 'cinema');
  const cloudJS = await readFile(new URL('../js/sincronizza.js', import.meta.url), 'utf8');
  let sessione, tentativi = 0;
  let riga = { updated_at: 'v1', data: { movies: {} } };
  const client = {
    auth: { onAuthStateChange(fn) { sessione = fn; } },
    from() {
      let scrittura, versione;
      return {
        select() { return this; },
        eq(campo, valore) { if (campo === 'updated_at') versione = valore; return this; },
        update(v) { scrittura = v; return this; },
        async maybeSingle() {
          if (!scrittura) return { data: structuredClone(riga) };
          if (++tentativi === 1) {
            riga = { updated_at: 'v2', data: { movies: { altro: { seen: true, myRating: 5 } } } };
          }
          if (versione !== riga.updated_at) return { data: null };
          riga = { ...scrittura, updated_at: 'v3' };
          return { data: { updated_at: 'v3' } };
        }
      };
    }
  };
  const sync = vm.runInNewContext(cloudJS + '\nsincronizza', { Store });
  const esegui = () => sync(client, 'a', () => true, dati => Store.fondi(dati));
  await esegui();
  assert.equal(tentativi, 2);
  assert.equal(riga.data.movies.altro.myRating, 5);
  assert.equal(riga.data.movies.altro.seen, true);
  assert.equal(riga.data.extra['tmdb-808'].title, 'Shrek');
  await esegui();
  assert.equal(tentativi, 2);
});

test('Una scrittura locale fallita viene segnalata fino al salvataggio successivo', async () => {
  const localStorage = { getItem: () => '{"schema":2,"movies":{}}', setItem() {} };
  const Store = vm.runInNewContext(storeJS + '\nStore', {
    localStorage,
    fetch: async () => ({ ok: true, json: async () => ({ movies: [] }) }),
    Programmazione: browser().Programmazione
  });
  await Store.init("test");
  assert.equal(Store.localeOk(), true);
  localStorage.setItem = () => { throw new Error('Spazio esaurito'); };
  Store.scarta(808);
  assert.equal(Store.localeOk(), false);
  localStorage.setItem = () => {};
  Store.riammetti(808);
  assert.equal(Store.localeOk(), true);
});

test('Un cartellone scaduto non annuncia proiezioni né sposta i film prima della verifica', () => {
  const { Programmazione: p } = browser();
  const indice = p.indicizza({ sale: { 'uci-bicocca': [
    { titolo: 'Behemoth! Una vita. Da ricomporre.', finoAl: '2026-12-12' }
  ] } });
  const oggi = '2026-12-13';
  assert.equal(p.stato({ title: 'Behemoth! - Una vita. Da ricomporre.' }, indice, oggi), 'in-verifica');
  assert.equal(p.stato({ title: 'Prima di oggi', release: oggi }, indice, oggi), 'in-verifica');
  assert.equal(p.stato({ title: 'Già fuori', release: '2026-11-12' }, indice, oggi), null);
  assert.equal(p.stato({ title: 'Futuro', release: '2026-12-16' }, indice, oggi), 'in-uscita');
});

test('Due profili nello stesso browser, catalogo comune e copia legacy separata', async () => {
  const archivio = new Map([['cineteca:v1',JSON.stringify({movies:{a:{seen:true,note:'vecchia'}}})]]);
  const localStorage = {getItem:k=>archivio.get(k),setItem:(k,v)=>archivio.set(k,v),removeItem:k=>archivio.delete(k)};
  const movies = [{id:'a',tmdbId:1,title:'Film',lista:'visto'}, {id:'b',tmdbId:2,title:'Altro',lista:'cinema'}];
  const sale = {'uci-bicocca': [{titolo:'Altro', finoAl:'2099-12-31'}]};
  const carica = async (id,base) => {
    const store = vm.runInNewContext(storeJS+'\nStore', {localStorage, Programmazione:browser().Programmazione,
      fetch: async url=>({ok:true,json:async()=>url.includes('programmazione')?{sale}:{movies}})});
    await store.init(id,base);
    return store;
  };
  const base = {a:{lista:'visto'},b:{lista:'cinema'}};
  const a = await carica('a',base);
  assert.equal(a.all().length,2);
  assert.equal(a.byId('a').user.note,'');
  a.setNote('a','privata');
  a.salvaProfilo({nome:'A',sale:['uci-bicocca']});
  assert.equal(a.byId('b').lista,'cinema');
  const b = await carica('b',{});
  assert.equal(b.all().length,0);
  assert.equal(b.catalogo().length,2);
  assert.equal(b.haFilm(1),false);
  assert.equal(b.profilo(),null);
  assert.equal(b.aggiungi(movies[0],'casa'),'a');
  assert.equal(b.byId('a').user.note,'');
  assert.equal(b.byId('a').user.seen,false);
  b.salvaProfilo({nome:'B',sale:[]});
  assert.equal(b.inProgrammazione(movies[1]),false);
  b.disfaAggiunta('a');
  assert.equal(b.haFilm(1),false);
  assert.equal((await carica('a',base)).byId('a').user.note,'privata');
  assert.equal((await carica('b',{})).all().length,0);
  assert.notEqual(a.chiave('news'),b.chiave('news'));
  await assert.rejects(b.init('a',base));
});

test('Il cambio di identità interrompe una lettura ancora in volo', async () => {
  const codice = await readFile(new URL('../js/sincronizza.js', import.meta.url), 'utf8');
  const sync = vm.runInNewContext(codice+'\nsincronizza');
  let attivo=true;
  const sb = {from(){return this;},select(){return this;},eq(){return this;},async maybeSingle(){attivo=false;return {data:{data:{movies:{}}}};}};
  await sync(sb,'a',()=>attivo,()=>assert.fail('stato di un altro account'));
});
