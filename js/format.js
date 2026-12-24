/* ══════════════════════════════════════════════════════════
   format.js — formattazione, helper DOM, poster
   ══════════════════════════════════════════════════════════ */

const F = (() => {
  const MESI = ['gennaio','febbraio','marzo','aprile','maggio','giugno',
                'luglio','agosto','settembre','ottobre','novembre','dicembre'];

  const GIORNO_MS = 86400000;
  const oggi = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };

  /* ── date ────────────────────────────────────────────── */
  function dataLunga(d) {
    if (!d) return 'Data da definire';
    return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`;
  }

  function dataBreve(d) {
    if (!d) return 'TBA';
    return `${String(d.getDate()).padStart(2,'0')}.${String(d.getMonth()+1).padStart(2,'0')}.${d.getFullYear()}`;
  }

  const meseAnno = d => `${MESI[d.getMonth()]} ${d.getFullYear()}`;

  /** Giorni che mancano all'uscita. Negativo = già uscito. */
  function giorniA(d) {
    if (!d) return null;
    return Math.round((d.getTime() - oggi().getTime()) / GIORNO_MS);
  }

  function attesa(d) {
    const g = giorniA(d);
    if (g === null) return 'In arrivo';
    if (g < 0)   return `Uscito ${-g} ${-g === 1 ? 'giorno' : 'giorni'} fa`;
    if (g === 0) return 'Esce oggi';
    if (g === 1) return 'Domani';
    if (g < 30)  return `Tra ${g} giorni`;
    const m = Math.round(g / 30.4);
    return `Tra ${m} ${m === 1 ? 'mese' : 'mesi'}`;
  }

  /** Countdown vivo all'uscita: giorni, ore, minuti, secondi. */
  function countdown(d) {
    if (!d) return [];
    let resto = Math.max(0, d.getTime() - Date.now());
    const passo = (ms) => { const n = Math.floor(resto / ms); resto -= n * ms; return n; };
    return [
      { v: passo(GIORNO_MS), l: 'giorni' },
      { v: passo(3600000),   l: 'ore' },
      { v: passo(60000),     l: 'min' },
      { v: passo(1000),      l: 'sec' }
    ];
  }

  /* Stato delle prevendite. Per gli spettacoli evento è l'unica
     data che conta davvero: se le perdi, il film lo perdi. */
  function prevendita(m) {
    if (!m.prevendita) return null;
    const d = new Date(`${m.prevendita}T00:00:00`);
    const g = giorniA(d);
    const uscito = (giorniA(m.releaseDate) ?? 1) < 0;

    if (g > 7)  return { stato: 'attesa',  g, data: d, testo: `prevendite dal ${dataBreve(d)}`, breve: `PREV ${g}G` };
    if (g > 1)  return { stato: 'vicina',  g, data: d, testo: `prevendite fra ${g} giorni`,      breve: `PREV ${g}G`, urgente: true };
    if (g === 1) return { stato: 'domani', g, data: d, testo: 'prevendite da domani',            breve: 'PREV DOMANI', urgente: true };
    if (g === 0) return { stato: 'oggi',   g, data: d, testo: 'prevendite aperte da oggi',       breve: 'PREVENDITE OGGI', urgente: true };
    if (!uscito) return { stato: 'aperte', g, data: d, testo: 'prevendite già aperte',           breve: 'PREVENDITE APERTE' };
    return null;   // film già uscito: le prevendite non interessano più
  }

  /* ── numeri ──────────────────────────────────────────── */
  function durata(min) {
    if (!min) return null;
    const h = Math.floor(min / 60), m = min % 60;
    return h ? `${h}h ${String(m).padStart(2,'0')}m` : `${m}m`;
  }

  function soldi(n) {
    if (!n) return null;
    if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
    if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
    if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
    return `$${n}`;
  }

  /* ── poster ──────────────────────────────────────────── */
  const TMDB_IMG = 'https://image.tmdb.org/t/p';
  /* I path TMDB arrivano già con lo slash iniziale: lo normalizzo per non generare "//". */
  const img = (path, size) => path ? `${TMDB_IMG}/${size}/${String(path).replace(/^\/+/, '')}` : null;

  /* Una locandina locale (riedizioni, eventi) batte sempre quella di TMDB:
     è quella che il pubblico vede davvero affissa. */
  /* La media dei voti: Rotten Tomatoes, Metacritic, IMDb e TMDB
     portati sulla stessa scala da 0 a 100, contando solo quelli che
     il film ha davvero. TMDB conta solo con abbastanza votanti. */
  function mediaVoti(m) {
    const voti = [m.rtScore, m.metascore, m.imdbRating != null ? m.imdbRating * 10 : null,
      m.tmdbRating && (m.tmdbVotes || 0) >= 50 ? m.tmdbRating * 10 : null]
      .filter(v => typeof v === 'number' && Number.isFinite(v) && v > 0);
    return voti.length ? voti.reduce((s, v) => s + v, 0) / voti.length : null;
  }
  /* Trama breve per le card: la prima frase, o un taglio pulito. */
  function tramaBreve(testo, max = 170) {
    const t = String(testo || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const frase = t.search(/[.!?](\s|$)/);
    if (frase > 40 && frase < max) return t.slice(0, frase + 1);
    return t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  }
  /* Il trailer: quello di TMDB se c'è, altrimenti una ricerca su YouTube. */
  const trailerUrl = m => m.trailer || 'https://www.youtube.com/results?search_query='
    + encodeURIComponent(`${m.title || ''} ${(m.release || '').slice(0, 4)} trailer ita`.trim());
  /* Generi e trama breve, il contenuto standard delle card di Scopri e Per te. */
  const genereTrama = m => {
    const generi = (m.genres || []).slice(0, 3).join(' · ');
    // Testo intero: le righe le taglia il CSS e un tocco lo apre.
    const trama = String(m.plot || m.trama || '').replace(/\s+/g, ' ').trim();
    return (generi ? `<p class="st-generi">${esc(generi)}</p>` : '') + (trama ? `<p class="st-trama">${esc(trama)}</p>` : '');
  };
  const linkTrailer = (m, testo = "▶") => `<a class="btn btn-ghost st-trailer" target="_blank" rel="noopener" href="${esc(trailerUrl(m))}"${!m.trailer && m.tmdbId ? ` data-trailer-id="${Number(m.tmdbId)}"` : ''} aria-label="Trailer di ${esc(m.title || '')}">${esc(testo)}</a>`;
  const poster   = (m, size = 'w500')    => m.posterLocale || img(m.poster, size);
  const backdrop = (m, size = 'w1280')   => img(m.backdrop, size);
  const profilo  = (path, size = 'w185') => img(path, size);

  const iniziali = nome => nome.split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase();

  /* Articolo giusto davanti al genere: "l'horror", non "il horror". */
  const ARTICOLI = {
    azione: "l'", avventura: "l'", animazione: "l'", horror: "l'",
    commedia: 'la ', famiglia: 'la ', storia: 'la ', musica: 'la ',
    fantascienza: 'la ', guerra: 'la ', commediamusicale: 'la ',
    crime: 'il ', documentario: 'il ', dramma: 'il ', drammatico: 'il ',
    fantasy: 'il ', mistero: 'il ', romance: 'il ', thriller: 'il ', western: 'il '
  };
  function conArticolo(genere) {
    const g = String(genere).toLowerCase();
    const art = ARTICOLI[g.replace(/\s+/g, '')] ?? (/^[aeiou]/.test(g) ? "l'" : 'il ');
    return art + g;
  }

  /* ── DOM ─────────────────────────────────────────────── */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

  /** Raggruppa una lista in una Map, preservando l'ordine di inserimento. */
  function raggruppa(items, chiave) {
    const map = new Map();
    for (const it of items) {
      const k = chiave(it);
      if (k == null) continue;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(it);
    }
    return map;
  }

  /** Conta le occorrenze di ogni valore restituito da `chiave` (che può dare array). */
  function conteggio(items, chiave) {
    const c = new Map();
    for (const it of items) {
      const v = chiave(it);
      for (const k of (Array.isArray(v) ? v : [v])) {
        if (k == null || k === '') continue;
        c.set(k, (c.get(k) || 0) + 1);
      }
    }
    return [...c.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  }

  function distanza(data, oggi = Programmazione.oggi()) {
    const giorni = Math.round((Date.parse(data) - Date.parse(oggi)) / GIORNO_MS);
    if (!Number.isFinite(giorni) || giorni < 0) return '';
    if (!giorni) return 'Oggi';
    if (giorni === 1) return 'Domani';
    if (giorni < 14) return `Tra ${giorni} giorni`;
    if (giorni < 45) return `Tra ${Math.round(giorni / 7)} settimane`;
    const mesi = Math.round(giorni / 30.44);
    return mesi === 1 ? 'Tra un mese' : `Tra ${mesi} mesi`;
  }

  /* La scala delle stelle, come la intende il titolare:
     1 pessimo · 2 bruttino · 3 bel film · 4 lo rivedrei · 5 tra i preferiti.
     Il tre è già un giudizio positivo, non una via di mezzo. */
  const STELLE = ['', 'Pessimo', 'Bruttino', 'Bel film', 'Lo rivedrei', 'Tra i miei preferiti'];
  const stelleTesto = n => STELLE[n] || '';
  // Gradimento da -1 a +1 per il consigliere.
  const stelleGradimento = n => [0, -1, -0.45, 0.35, 0.75, 1][n] ?? 0;
  // Su scala da cento, confrontabile con Rotten Tomatoes e Metacritic.
  const stellePercento = n => [0, 20, 40, 65, 82, 95][n] ?? 0;

  /* Nomi delle sale come link agli orari su MyMovies. */
  const linkSale = sale => sale.map(x =>
    `<a href="${esc(x.url)}" target="_blank" rel="noopener"${x.vicina ? ' class="vicina"' : ''} title="Orari di oggi: ${esc(x.nome)}${x.vicina ? ' (a piedi da casa)' : ''}">${x.vicina ? '🚶 ' : ''}${esc(x.nome)}</a>`).join(' · ');

  /* Il pulsante unico per rimettere un film Sul divano: verde, un più e un divano.
     `attrs` porta i data-* di chi lo usa; `attivo` lo mostra già premuto. */
  const SOFA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M5 18v2M19 18v2"/></svg>';
  function bottoneDivano(attrs, attivo = false, testo = '') {
    const etichetta = attivo ? 'Togli dal divano' : 'Mettilo Sul divano';
    return `<button type="button" class="btn-divano${attivo ? ' is-attivo' : ''}${testo ? ' con-testo' : ''}" ${attrs} aria-label="${etichetta}${testo && testo !== etichetta ? ': ' + testo : ''}" title="${etichetta}" aria-pressed="${attivo}"><b>${attivo ? '✓' : '+'}</b>${SOFA}${testo ? `<span>${testo}</span>` : ''}</button>`;
  }

  return { bottoneDivano, linkSale, STELLE, stelleTesto, stelleGradimento, stellePercento, distanza, MESI, dataLunga, dataBreve, meseAnno, giorniA, attesa, countdown,
           durata, soldi, poster, mediaVoti, tramaBreve, trailerUrl, genereTrama, linkTrailer, backdrop, profilo, iniziali, conArticolo, prevendita,
           esc, raggruppa, conteggio };
})();
