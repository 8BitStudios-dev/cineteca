/* Catalogo pubblico e copia locale del profilo verificato da Supabase. */
const Store = (() => {
  let KEY;
  let base = {};
  const chiave = campo => {
    if (!KEY) throw new Error('Profilo non verificato');
    return KEY + ':' + campo;
  };
  function profilo() {
    const p = state.profilo;
    if (!p?.servizi?.includes('Apple TV')) return p || null;
    return { ...p, servizi:[...new Set(p.servizi.map(s => s === 'Apple TV' ? 'Apple TV+' : s))] };
  }
  let cartellone;
  function selezionaSale() {
    const sale = profilo()?.sale;
    spettacoli = Programmazione.indicizza(cartellone, sale);
    storicoSale = Programmazione.storia(cartellone, sale);
  }
  function salvaProfilo(dati) {
    const prima = Date.parse(state.profilo?.updatedAt) || 0;
    state.profilo = { ...dati, updatedAt:new Date(Math.max(prima+1, Date.now())).toISOString() };
    selezionaSale();
    save();
  }

  let catalog = [];
  let storicoSale = [];
  let spettacoli = Programmazione.indicizza();
  let state = { movies: {}, updatedAt: null };
  const listeners = new Set();

  /* ── persistenza ─────────────────────────────────────── */
  let locale = null;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) {
        localStorage.setItem(KEY + ':test', '1');
        localStorage.removeItem?.(KEY + ':test');
      }
      if (raw) state = { ...state, ...JSON.parse(raw) };
      locale = true;
    } catch (err) {
      locale = false;
      throw new Error('Copia locale non leggibile. Nessun dato sovrascritto.');
    }
  }

  function save() {
    if (!KEY) throw new Error("Sessione assente");
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      locale = true;
    } catch (err) {
      locale = false;
      console.warn('Salvataggio fallito (quota o modalità privata).', err);
    }
    listeners.forEach(fn => fn());
  }

  /* ── stato per singolo film ──────────────────────────── */
  const blank = () => ({
    seen: false, fav: false, myRating: 0, note: '',
    rewatch: false,          // visto al cinema, aspetto che esca per rivederlo
    pronto: false,           // ce l'ho a portata di mano: si guarda quando voglio
    rimosso: false,          // tolto dalla libreria: non mi interessa più
    listaScelta: null,       // sposto io dove sta: 'cinema' | 'casa' | null
    addedAt: null, seenAt: null
  });

  /* Valore di partenza del film: quelli dell'archivio nascono già visti.
     Deve valere anche alla prima modifica, altrimenti mettere una stella
     a un film visto lo farebbe tornare "da vedere". */
  function predefinito(id) {
    const m = base[id];
    return { ...blank(), seen: m?.lista === 'visto', rewatch: Boolean(m?.rivedere) };
  }

  function userState(id) {
    return { ...predefinito(id), ...(state.movies[id] || {}) };
  }

  function patch(id, changes) {
    const next = { ...userState(id), ...changes };
    if (!next.addedAt) next.addedAt = new Date().toISOString();
    // Serve a fondere due dispositivi: a parità di film vince il più recente.
    const precedente = Date.parse(next.updatedAt || next.addedAt) || 0;
    next.updatedAt = new Date(Math.max(new Date().getTime(), precedente + 1)).toISOString();
    state.movies[id] = next;
    save();
    return next;
  }

  /* ── azioni ──────────────────────────────────────────── */
  const toggleSeen = id => {
    const seen = !userState(id).seen;
    return patch(id, { seen, rewatch: false, seenAt: seen ? new Date().toISOString() : null });
  };
  const toggleFav = id => patch(id, { fav: !userState(id).fav });
  const togglePronto = id => patch(id, { pronto: !userState(id).pronto });
  const rimuovi      = id => patch(id, { rimosso: true });
  const ripristina   = id => patch(id, { rimosso: false });
  /* Sposta un film fra cinema e divano senza toccare il catalogo. */
  const spostaIn     = (id, lista) => patch(id, { listaScelta: lista });

  /* Segnare "da rivedere" implica averlo visto. */
  const toggleRewatch = id => {
    const u = userState(id);
    return patch(id, { rewatch: !u.rewatch, seen: u.rewatch ? u.seen : true });
  };
  const setRating = (id, myRating) => patch(id, { myRating });
  const setNote   = (id, note)     => patch(id, { note });

  /* ── catalogo ────────────────────────────────────────── */

  /** Rilegge il catalogo da disco/rete senza toccare lo stato personale. */
  let ultimoCatalogo, ultimeSale;
  let offerte = {};
  async function refresh() {
    const nuoveOfferte = fetch('data/offerte.json', { cache:'no-cache' })
      .then(res => res.ok ? res.json() : null).catch(() => null);
    const nuovaProgrammazione = fetch('data/programmazione.json', { cache: 'no-cache' })
      .then(res => res.ok ? res.json() : null)
      .catch(() => null);
    let data = null;
    for (const url of ['data/movies.json', 'data/seed.json']) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) continue;
        data = await res.json();
        break;
      } catch (err) { /* provo la sorgente successiva */ }
    }
    if (!data) throw new Error('Nessun catalogo caricabile (data/movies.json o data/seed.json).');

    // Ignora i timestamp di generazione e conserva il cartellone se la rete manca.
    const datiSale = await nuovaProgrammazione;
    const filmJSON = JSON.stringify(data.movies);
    const saleJSON = datiSale ? JSON.stringify(datiSale) : ultimeSale;
    const prezzi = await nuoveOfferte;
    const prezziCambiati = prezzi && JSON.stringify(prezzi) !== JSON.stringify(offerte);
    if (prezziCambiati) offerte = prezzi;
    const cambiato = !!prezziCambiati || filmJSON !== ultimoCatalogo || saleJSON !== ultimeSale;
    const info = { cambiato, enriched: Boolean(data.enrichedAt), enrichedAt: data.enrichedAt || null, source: data.generatedFrom };
    if (!cambiato) return info;

    catalog = (data.movies || []).map(m => ({
      ...m, lista: base[m.id]?.lista || null, rivedere: Boolean(base[m.id]?.rivedere),
      genres:    m.genres    || [],
      countries: m.countries || [],
      cast:      m.cast      || [],
      releaseDate: m.release ? new Date(`${m.release}T00:00:00`) : null
    }));
    const nuovoIndice = Programmazione.indicizza(datiSale);
    if (nuovoIndice.verifica && nuovoIndice.verifica >= (spettacoli.verifica || '')) {
      cartellone = datiSale;
      selezionaSale();
    }
    ultimoCatalogo = filmJSON;
    ultimeSale = saleJSON;
    return info;
  }

  // Una sola identità per pagina. Il cambio account ricrea tutto il contesto.
  async function init(uid, archivio = {}) {
    if (!uid || KEY) throw new Error('Identità non valida');
    KEY = 'cineteca:v3:' + uid;
    base = archivio;
    load();
    const info = await refresh();
    // Le copie V1 sono importate separatamente, solo dal titolare.
    return info;
  }

  /* Una scelta Cinema resta salvata anche quando il film passa a Da vedere.
     Se torna in programmazione, torna visibile in Cinema. */
  function conStato(m, oggi) {
    const user = userState(m.id);
    const listaScelta = user.listaScelta || m.lista || (user.seen ? "casa" : null);
    const statoCinema = Programmazione.stato(m, spettacoli, oggi);
    const lista = user.rewatch ? 'casa' : !user.seen && listaScelta === 'cinema' && !statoCinema ? 'casa' : listaScelta;
    const avvisoSale = !user.seen && listaScelta === 'cinema' && statoCinema !== 'in-uscita'
      ? Programmazione.avviso(m, storicoSale, oggi) : null;
    const doveSala = statoCinema === 'in-sala' || statoCinema === 'in-verifica'
      ? Programmazione.saleDi(m, spettacoli, oggi) : [];
    return { ...m, lista, listaScelta, statoCinema, avvisoSale, doveSala, user, offerte: offerte[m.tmdbId] };
  }
  /* ── i film aggiunti da te ───────────────────────────────
     Dal trailer alla libreria con un tocco: il film non sta nel
     catalogo del sito, sta nel tuo stato (e quindi si sincronizza
     come tutto il resto). Ha la stessa forma di un film del catalogo
     perché il resto dell'app non deve accorgersi della differenza. */
  const extra = () => Object.values(state.extra || {}).map(x => ({
    ...x, genres: x.genres || [], countries: x.countries || [], cast: x.cast || [],
    releaseDate: x.release ? new Date(`${x.release}T00:00:00`) : null, extra: true
  }));

  /* lista: 'cinema' | 'casa' | 'visto'. "Visto" è un film che entra
     direttamente fra quelli già guardati — la cineteca virtuale si
     costruisce così, un film alla volta — e per l'app è un film da
     casa con la spunta: dove l'avresti visto non conta più. */
  // Solo in memoria, per il toast e la cronologia del mazzo.
  const precedenti = new Map();
  function aggiungi(film, lista, voto) {
    const originale = catalog.find(x => x.tmdbId === film.tmdbId);
    const id = originale?.id || `tmdb-${film.tmdbId}`;
    precedenti.set(id, { prima: userState(id), extra: state.extra?.[id],
      escluso: scartato(film.tmdbId), tmdbId: film.tmdbId, presente: !!byId(id) });
    const visto = lista === 'visto';
    const dove = visto ? 'casa' : lista;
    state.extra = state.extra || {};
    if (!originale && !state.extra[id]) {
      const { perche, motivi, origine, youtube, trailerTipo, trailerLingua, trailerPubblicato, contesto, fonte, categoria, proposto, ...dati } = film;
      state.extra[id] = { ...dati, id, lista: dove, addedAt: new Date().toISOString() };
    }
    // Se l'avevi scartato e ora lo vuoi, il ripensamento vince.
    if (scartato(film.tmdbId)) riabilita(`tmdb-${film.tmdbId}`);
    if (state.movies[id]?.annullato) {
      state.movies[id] = { updatedAt: state.movies[id].updatedAt };
    }
    patch(id, visto
      ? { ...(Number.isInteger(voto) && voto >= 1 && voto <= 5 ? { myRating:voto } : {}), listaScelta: dove, rimosso: false, annullato: false, rewatch: false, seen: true, seenAt: new Date().toISOString() }
      : { listaScelta: dove, rimosso: false, annullato: false });
    return id;
  }
  function disfaAggiunta(id) {
    const prima = precedenti.get(id);
    if (!prima) return;
    precedenti.delete(id);
    if (!prima.extra) delete state.extra[id];
    // Mantieni una revisione più recente anche quando il film deve sparire.
    const ripristino = { ...prima.prima, updatedAt: state.movies[id].updatedAt };
    if (!prima.presente) Object.assign(ripristino, { annullato: true, rimosso: true });
    state.movies[id] = ripristino;
    if (prima.escluso) scarta(prima.tmdbId);
    patch(id, {});
  }
  const idDiTmdb = tmdbId => all().find(m => m.tmdbId === tmdbId)?.id || null;
  const haFilm = tmdbId => !!idDiTmdb(tmdbId);

  /* ── i film che non ti interessano ───────────────────────
     Un "no" detto a un trailer o a una proposta vale per sempre:
     quel film non torna né fra i trailer né fra le scoperte. È
     stato personale come il resto, quindi viaggia con la sincronia. */
  // Separato dagli scarti permanenti. Anche Annulla è una revisione sincronizzabile.
  function rinviaConsiglio(id, attivo = true) {
    state.rinvii ||= {};
    const quando = Math.max(Date.now(), (state.rinvii[id]?.quando || 0) + 1);
    state.rinvii[id] = { quando, fino: attivo ? quando + 90 * 86400000 : 0 };
    save();
  }
  const rinviato = (id, ora = Date.now()) => (state.rinvii?.[id]?.fino || 0) > ora;

  function scarta(tmdbId, film) {
    const id = `tmdb-${tmdbId}`;
    state.scartati ||= {};
    if (film?.title) {
      state.titoliEsclusi ||= {};
      state.titoliEsclusi[id] = film.title;
    }
    const precedente = Date.parse(state.riammessi?.[id]) || 0;
    state.scartati[id] = new Date(Math.max(new Date().getTime(), precedente + 1)).toISOString();
    save();
  }
  function riabilita(id) {
    state.riammessi ||= {};
    state.riammessi[id] = new Date(Math.max(new Date().getTime(), Date.parse(state.scartati[id]) || 0)).toISOString();
    delete state.scartati[id];
  }
  const riammetti = tmdbId => { if (scartato(tmdbId)) { riabilita(`tmdb-${tmdbId}`); save(); } };
  const scartato  = tmdbId => Boolean((state.scartati || {})[`tmdb-${tmdbId}`]);
  const quantiScartati = () => Object.keys(state.scartati || {}).length;

  /* ── lo swipe sul divano ─────────────────────────────────
     Destra aggiunge il film fra i visti (con aggiungi). Sinistra
     lo nasconde dal mazzo e basta: "non l'ho visto" non vuol dire
     "non mi interessa", quindi il film resta consigliabile. */
  function segnaSwipe(tmdbId, esito) {
    state.swipe ||= {};
    const id = `tmdb-${tmdbId}`;
    const precedente = Date.parse(state.swipe[id]?.quando) || 0;
    state.swipe[id] = { esito, quando: new Date(Math.max(Date.now(), precedente + 1)).toISOString() };
    save();
  }
  function annullaSwipe(tmdbId) {
    // Un annullamento è a sua volta una scelta datata, così vince anche sugli altri dispositivi.
    segnaSwipe(tmdbId, 'annullato');
  }
  const esitoSwipe = tmdbId => {
    const e = (state.swipe || {})[`tmdb-${tmdbId}`]?.esito;
    return e && e !== 'annullato' ? e : null;
  };
  const quantiSwipe = () => Object.values(state.swipe || {}).filter(v => v.esito !== 'annullato').length;

  /* Compresi quelli tolti: serve solo a poterli ripescare. */
  const catalogo = () => {
    const oggi = Programmazione.oggi();
    const presenti = new Set(catalog.map(m => m.id));
    return [...catalog, ...extra().filter(m => !presenti.has(m.id))].map(m => conStato(m, oggi));
  };
  const tutti = () => catalogo().filter(m => !m.user.annullato && (m.lista || m.user.seen));
  const all = () => tutti().filter(m => !m.user.rimosso);
  const byId = id => tutti().find(m => m.id === id) || null;

  const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };

  /* ── ponte verso il cloud ────────────────────────────────
     Il sync non deve conoscere la struttura interna: gli do
     lo stato grezzo e un modo per rimpiazzarlo o fonderlo. */

  const stato = () => JSON.parse(JSON.stringify(state));

  /** Quanti film hai davvero toccato: serve al cloud per non
      sovrascrivere un archivio pieno con uno vuoto. */
  const quantiToccati = () => Object.keys(state.movies || {}).length;

  /** Fonde uno stato remoto con quello locale, film per film:
      a parità di titolo vince la modifica più recente. */
  function fondi(remoto) {
    if (!remoto || !remoto.movies) return false;
    let cambiato = false;
    if (remoto.profilo?.updatedAt > (state.profilo?.updatedAt || '')) {
      state.profilo = remoto.profilo;
      selezionaSale();
      cambiato = true;
    }

    for (const [id, loro] of Object.entries(remoto.movies)) {
      const mio = state.movies[id];
      if (!mio) { state.movies[id] = loro; cambiato = true; continue; }

      const quandoLoro = Date.parse(loro.updatedAt || loro.addedAt || 0) || 0;
      const quandoMio  = Date.parse(mio.updatedAt  || mio.addedAt  || 0) || 0;
      if (quandoLoro > quandoMio) { state.movies[id] = loro; cambiato = true; }
    }

    // Un annullamento più recente prevale su una vecchia copia del film.
    state.extra ||= {};
    for (const [id, film] of Object.entries(remoto.extra || {})) {
      if (!state.extra[id] && !state.movies[id]?.annullato) { state.extra[id] = film; cambiato = true; }
    }
    for (const id of Object.keys(state.extra)) {
      if (state.movies[id]?.annullato) { delete state.extra[id]; cambiato = true; }
    }
    for (const [id, titolo] of Object.entries(remoto.titoliEsclusi || {})) {
      state.titoliEsclusi ||= {};
      if (!state.titoliEsclusi[id]) { state.titoliEsclusi[id] = titolo; cambiato = true; }
    }
    state.rinvii ||= {};
    for (const [id, loro] of Object.entries(remoto.rinvii || {})) {
      if (loro?.quando > (state.rinvii[id]?.quando || 0)) { state.rinvii[id] = loro; cambiato = true; }
    }
    state.swipe ||= {};
    for (const [id, loro] of Object.entries(remoto.swipe || {})) {
      if ((loro?.quando || '') > (state.swipe[id]?.quando || '')) { state.swipe[id] = loro; cambiato = true; }
    }
    for (const campo of ['scartati', 'riammessi']) {
      state[campo] ||= {};
      for (const [id, quando] of Object.entries(remoto[campo] || {})) {
        if (quando > (state[campo][id] || '')) { state[campo][id] = quando; cambiato = true; }
      }
    }
    for (const [id, quando] of Object.entries(state.riammessi)) {
      if (state.scartati[id] && quando >= state.scartati[id]) delete state.scartati[id];
    }
    if (remoto.schema > (state.schema || 0)) state.schema = remoto.schema;
    if (cambiato) save();
    return cambiato;
  }

  return { chiave, profilo, salvaProfilo, catalogo, localeOk: () => locale, statoSale: m => Programmazione.stato(m, spettacoli),
           inProgrammazione: m => ['in-sala','in-verifica'].includes(Programmazione.stato(m, spettacoli)), init, refresh, all, tutti, byId, userState, aggiungi, disfaAggiunta, haFilm, idDiTmdb,
           rinviaConsiglio, rinviato, scarta, riammetti, scartato, quantiScartati, segnaSwipe, annullaSwipe, esitoSwipe, quantiSwipe,
           toggleSeen, toggleFav, toggleRewatch, togglePronto, rimuovi, ripristina, spostaIn, setRating, setNote, subscribe,
           stato, fondi, quantiToccati,
           permanenza: m => Programmazione.permanenza(m, storicoSale, Programmazione.oggi()) };
})();
