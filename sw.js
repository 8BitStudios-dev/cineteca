// Shell versionata atomica, dati pubblici prima dalla rete.
const CACHE = 'cineteca-v202612211233';
const SHELL = [
  './css/accesso.css','./css/profilo.css','./js/profilo.js','./js/sincronizza.js',
  ...['amazon', 'amazonhbomax', 'amazoniwonderfull', 'amazonmgmplus', 'amazonparamountplus', 'amazonprimevideo', 'appletvplus', 'cgtv', 'chili', 'disneyplus', 'itunes', 'max', 'netflix', 'nowtv', 'paramountplus', 'skygo', 'timvision', 'wuaki'].map(n => `./assets/servizi/${n}.webp`),
  './', './index.html', './css/styles.css',
  './js/avviso.js', './js/programmazione.js', './js/store.js', './js/divano.js', './js/freschezza.js', './js/format.js', './js/charts.js',
  './js/schede.js', './js/consiglia.js', './js/persone.js', './js/gusti.js', './js/perte.js', './js/notizie.js', './js/stats.js', './js/detail.js', './js/swipe.js', './js/streaming.js', './js/prossimo.js', './js/cercatmdb.js', './js/coppia.js', './js/cloud-config.js', './js/cloud.js', './js/uscite.js', './js/aggiorna.js', './js/app.js',
  './data/offerte.json', './data/notizie.json', './data/movies.json', './data/programmazione.json', './data/uscite.json', './manifest.webmanifest', './assets/icon-180.png', './assets/icon-192.png', './assets/logo-mark.png'
];

const versione = CACHE.split('-v')[1];
const risorse = SHELL.map(u => /\.(js|css)$/.test(u) ? `${u}?v=${versione}` : u);
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(risorse.map(u => new Request(u, { cache: 'reload' })));
    for (const pagina of ['./', './index.html']) {
      const html = await (await cache.match(pagina)).text();
      if (!html.includes(`js/app.js?v=${versione}`)) throw Error('Versioni discordanti');
    }
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'ATTIVA') e.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('cineteca-v') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  // Mai archiviare callback di accesso con codici o parametri personali.
  const pagina = request.mode === 'navigate';
  if (pagina && url.search) {
    e.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  const relativo = './' + url.href.slice(self.registration.scope.length);
  if (pagina || (risorse.includes(relativo) && /\.(css|js)\?/.test(relativo))) {
    e.respondWith(caches.open(CACHE).then(async cache =>
      await cache.match(pagina ? './index.html' : request) || fetch(request)));
    return;
  }
  // Il controllo versione deve vedere l'HTML remoto senza sovrascrivere la shell.
  if (!relativo.startsWith('./data/') && !relativo.startsWith('./assets/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const chiave = url.origin + url.pathname;
    try {
      const res = await fetch(request);
      if (res.ok) {
        await cache.put(chiave, res.clone()).catch(() => {});
        return res;
      }
      return await cache.match(chiave) || res;
    } catch {
      return await cache.match(chiave) || Response.error();
    }
  })());
});
