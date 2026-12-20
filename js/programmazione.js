/* La programmazione è pubblica. La lista scelta e lo stato Visto restano personali. */
const Programmazione = (() => {
  const sale = [
    'notorious-gloria', 'citylife-anteo', 'ducale', 'ariosto', 'mexico',
    'anteo-palazzo', 'notorious-merlata', 'the-space-rozzano', 'uci-bicocca', 'notorious-sesto'
  ];
  // Nomi brevi, nello stesso ordine di vicinanza a De Angeli.
  const nomi = {
    'notorious-gloria': 'Gloria', 'citylife-anteo': 'Anteo CityLife', 'ducale': 'Ducale',
    'ariosto': 'Ariosto', 'mexico': 'Mexico', 'anteo-palazzo': 'Anteo Palazzo',
    'notorious-merlata': 'Notorious Merlata', 'the-space-rozzano': 'The Space Rozzano',
    'uci-bicocca': 'UCI Bicocca', 'notorious-sesto': 'Notorious Sesto'
  };
  // Pagina MyMovies della sala, con orari e link ai biglietti.
  const pagine = {
    'notorious-gloria': 'milano/5547', 'citylife-anteo': 'milano/23208', 'ducale': 'milano/5441',
    'ariosto': 'milano/5430', 'mexico': 'milano/5546', 'anteo-palazzo': 'milano/5431',
    'notorious-merlata': 'milano/24450', 'the-space-rozzano': 'milano/rozzano/20142',
    'uci-bicocca': 'milano/6748', 'notorious-sesto': 'milano/sestosangiovanni/6079'
  };
  // A piedi da piazzale De Angeli entro una mezz'ora, dalla più vicina.
  const vicine = ['citylife-anteo', 'notorious-gloria', 'ducale', 'ariosto', 'mexico'];
  const sala = id => ({ id, nome: nomi[id], vicina: vicine.includes(id), url: `https://www.mymovies.it/cinema/${pagine[id]}/` });
  const calendario = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' });
  const oggi = (adesso = new Date()) => calendario.format(adesso);

  function chiave(titolo) {
    return (titolo || '').normalize('NFD').replace(/\p{M}/gu, '')
      .toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  const dataValida = data => typeof data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data)
    && new Date(data).toJSON()?.slice(0, 10) === data;

  function indicizza(dati, preferite = sale) {
    const finoAl = new Map();
    const dove = new Map();
    for (const id of sale) {
      if (!preferite.includes(id)) continue;
      const film = dati?.sale?.[id];
      if (!Array.isArray(film)) continue;
      for (const voce of film) {
        if (typeof voce?.titolo !== 'string' || !dataValida(voce.finoAl)) continue;
        const titolo = chiave(voce.titolo);
        if (!titolo) continue;
        if (voce.finoAl > (finoAl.get(titolo) || '')) finoAl.set(titolo, voce.finoAl);
        const elenco = dove.get(titolo) || [];
        const gia = elenco.find(x => x.id === id);
        if (gia) gia.finoAl = gia.finoAl > voce.finoAl ? gia.finoAl : voce.finoAl;
        else elenco.push({ id, finoAl: voce.finoAl });
        dove.set(titolo, elenco);
      }
    }
    // Il raccoglitore pubblica un cartellone giornaliero solo dopo aver
    // verificato le sale leggibili. La mezzanotte non è una verifica.
    const verifica = [...finoAl.values()].sort().at(-1);
    return { finoAl, dove, verifica };
  }

  function stato(film, indice, giorno = oggi()) {
    const { finoAl, verifica } = indice;
    const presente = [film.title, film.originalTitle].some(t => (finoAl.get(chiave(t)) || '') >= giorno);
    if (presente) return 'in-sala';
    if (dataValida(film.release) && film.release > giorno) return 'in-uscita';
    if (verifica && verifica < giorno) {
      const inCartellone = [film.title, film.originalTitle].some(t => finoAl.get(chiave(t)) === verifica);
      if (inCartellone || (dataValida(film.release) && film.release > verifica)) return 'in-verifica';
    }
    return null;
  }

  /* Le sale dove il film è in cartellone oggi. Se il cartellone di oggi
     non è ancora arrivato, quelle dell'ultima verifica. */
  function saleDi(film, indice, giorno = oggi()) {
    const { dove, verifica } = indice;
    if (!dove) return [];
    const soglia = verifica && verifica < giorno ? verifica : giorno;
    const trovate = new Set();
    for (const t of [film.title, film.originalTitle]) {
      for (const x of dove.get(chiave(t)) || []) if (x.finoAl >= soglia) trovate.add(x.id);
    }
    const ordine = [...vicine, ...sale.filter(id => !vicine.includes(id))];
    return ordine.filter(id => trovate.has(id)).map(sala);
  }

  function storia(dati, preferite = sale) {
    // I vecchi totali aggregati sono attendibili solo per la selezione completa.
    if (!sale.every(id => preferite.includes(id))) {
      const storico = {};
      for (const [giorno, cinema] of Object.entries(dati?.storicoSale || {})) {
        const titoli = {};
        for (const id of preferite) {
          for (const t of cinema[id] || []) titoli[t] = (titoli[t] || 0) + 1;
        }
        storico[giorno] = titoli;
      }
      dati = { storico };
    }
    return Object.entries(dati?.storico || {}).filter(([d]) => dataValida(d))
      .sort(([a],[b]) => b.localeCompare(a))
      .map(([data, titoli]) => ({ data, conteggi: new Map(Object.entries(titoli).map(([t,n]) => [chiave(t), n])) }));
  }

  function avviso(film, storico, giorno) {
    if (storico[0]?.data !== giorno) return null;
    const nomi = [chiave(film.title), chiave(film.originalTitle)];
    const saleIn = r => Math.max(...nomi.map(n => r.conteggi.get(n) || 0));
    const oggiSale = saleIn(storico[0]);
    const precedenti = storico.slice(1);
    const ultimo = precedenti.find(r => saleIn(r) > 0);
    if (!oggiSale && ultimo) return { tipo: 'uscito', data: ultimo.data };
    const settimana = Date.parse(giorno) - 7 * 86400000;
    if (oggiSale === 1 && precedenti.some(r => Date.parse(r.data) >= settimana && saleIn(r) >= 2))
      return { tipo: 'ultima', data: giorno };
    return null;
  }

  /* Fino a quando resta in sala. MyMovies pubblica solo gli orari di
     oggi e nessun cinema annuncia una data di fine: si sa da quanti
     giorni è in cartellone, in quante sale e se le sale calano. La
     settimana di programmazione italiana va da giovedì a mercoledì,
     il mercoledì è solo un riferimento. */
  function permanenza(film, storico, giorno = oggi()) {
    const nomi = [chiave(film.title), chiave(film.originalTitle)];
    const saleIn = r => Math.max(...nomi.map(n => r.conteggi.get(n) || 0));
    const presenze = storico.filter(r => saleIn(r) > 0);
    if (!presenze.length) return null;
    const primo = presenze.at(-1).data;
    const giorni = Math.round((Date.parse(giorno) - Date.parse(primo)) / 86400000) + 1;
    if (storico[0].data !== giorno) return null;
    const adesso = saleIn(storico[0]);
    if (!adesso) return null;
    const picco = Math.max(...presenze.map(saleIn));
    const d = new Date(giorno + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + (3 - d.getUTCDay() + 7) % 7);        // mercoledì
    const finoAl = calendario.format(d);
    const stima = adesso <= 1 && picco >= 2 ? 'ultima' : adesso && adesso <= picco / 2 ? 'calo' : 'stabile';
    return { giorni, almeno: primo === storico.at(-1).data, sale: adesso, picco, finoAl, stima };
  }

  return { sale, nomi, sala, oggi, indicizza, stato, saleDi, storia, avviso, permanenza };
})();
