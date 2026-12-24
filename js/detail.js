/* ══════════════════════════════════════════════════════════
   detail.js — scheda film a tutto schermo
   ══════════════════════════════════════════════════════════ */

const Detail = (() => {
  const sheet = document.getElementById('sheet');
  const body  = document.getElementById('sheet-body');
  let currentId = null;
  let lastFocus = null;
  let recupero = null;

  /* ── apertura / chiusura ─────────────────────────────── */
  function open(id, offerte = false) {
    currentId = id;
    recupero = null;
    lastFocus = document.activeElement;
    render();
    sheet.hidden = false;
    document.body.classList.add('is-locked');
    sheet.querySelector('.sheet-panel').scrollTop = 0;
    sheet.querySelector('.sheet-close').focus();
    if (offerte) {
      const sezione = body.querySelector('.fonte-offerte')?.closest('section');
      if (sezione) {
        sezione.tabIndex = -1;
        sezione.focus({preventScroll:true});
        sezione.scrollIntoView({block:'center'});
      }
    }
  }

  function close() {
    sheet.hidden = true;
    document.body.classList.remove('is-locked');
    currentId = null;
    if (lastFocus) lastFocus.focus();
  }

  const isOpen = () => !sheet.hidden;

  /* Con la scheda aperta il Tab non deve uscire e girovagare
     fra le locandine dietro al velo. */
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !isOpen()) return;
    const dentro = [...sheet.querySelectorAll('a[href], button, textarea, input, select')]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if (!dentro.length) return;

    const primo = dentro[0], ultimo = dentro.at(-1);
    if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus(); }
    else if (!sheet.contains(document.activeElement)) { e.preventDefault(); primo.focus(); }
  });

  /* ── rendering ───────────────────────────────────────── */
  function render() {
    const m = Store.byId(currentId);
    if (!m) return close();
    const u = m.user;

    const bd = F.backdrop(m) || F.poster(m, 'w780');
    const dataNonIT = m.releaseFonte === 'US' || m.releaseFonte === 'globale';

    const fatti = [
      m.releaseDate && { t: F.dataLunga(m.releaseDate), accent: true },
      dataNonIT && { t: m.releaseFonte === 'US' ? 'data USA, non confermata in Italia'
                                                : 'data internazionale, non confermata in Italia', avviso: true },
      (() => { const p = F.prevendita(m); return p && { t: `🎫 ${p.testo}`, prev: true, urgente: p.urgente }; })(),
      { t: m.statoCinema === 'in-sala' ? 'In sala' : m.statoCinema === 'in-verifica' ? 'In attesa degli orari di oggi' : F.attesa(m.releaseDate) },
      F.durata(m.runtime) && { t: F.durata(m.runtime) },
      ...m.genres.map(g => ({ t: g })),
      m.countries.length && { t: m.countries.join(' · ') },
      m.director && { t: `regia di ${m.director}` }
    ].filter(Boolean);

    /* Quando la scheda si ridisegna sullo stesso film (hai messo una
       stella, l'hai segnato visto) la locandina in cima è identica:
       riuso il nodo <img> già decodificato invece di crearne uno
       nuovo, che ripartirebbe da un riquadro vuoto. */
    const vecchiaImg = body.querySelector('.d-hero img');

    body.innerHTML = `
      <div class="d-hero${bd ? '' : ' is-nudo'}">
        ${bd ? `<img src="${bd}" alt="">` : ''}
        ${m.tagline ? `<blockquote class="d-quote">${F.esc(m.tagline)}</blockquote>` : ''}
        <div class="d-head">
          <h2 id="sheet-title">${F.esc(m.title)}</h2>
          ${m.originalTitle && m.originalTitle !== m.title
            ? `<p class="d-orig">${F.esc(m.originalTitle)}</p>` : ''}
          <div class="d-facts">
            ${fatti.map(f => `<span class="fact${f.accent ? ' fact-accent' : ''}${
              f.avviso ? ' fact-avviso' : ''}${f.prev ? ' fact-prev' : ''}${
              f.urgente ? ' is-urgente' : ''}">${f.avviso ? '⚠ ' : ''}${F.esc(f.t)}</span>`).join('')}${
              m.doveSala?.length ? `<span class="fact fact-sale">${m.doveSala[0].vicina ? "" : "📍 "}${F.linkSale(m.doveSala)}</span>` : ''}
          ${m.evento ? `<p class="d-evento">${F.esc(m.evento)}</p>` : ''}
          </div>
        </div>
      </div>

      <div class="d-body">
        ${comandi(m)}
        ${inSala(m)}
        ${trama(m)}

        <section class="d-section d-voto">
          <h4>Il mio voto</h4>
          <div class="rate" data-act="rate">
            ${[1,2,3,4,5].map(n =>
              `<button class="star${n <= u.myRating ? ' is-on' : ''}" data-star="${n}"
                       aria-label="${n} ${n === 1 ? 'stella' : 'stelle'}: ${F.stelleTesto(n)}" title="${F.stelleTesto(n)}">★</button>`).join('')}
            ${u.myRating ? `<span class="rate-testo">${F.stelleTesto(u.myRating)}</span><button class="rate-clear" data-star="0">azzera</button>` : ''}
          </div>
        </section>

        ${u.seen && m.tmdbId && typeof Coppia !== 'undefined' ? (() => {
          const vp = Coppia.votoPia(m.tmdbId);
          return `<section class="d-section d-voto">
          <h4>Il voto di ${F.esc(Coppia.nome())}</h4>
          <div class="rate">
            ${[1,2,3,4,5].map(n =>
              `<button class="star${n <= vp ? ' is-on' : ''}" data-pia-star="${n}"
                       aria-label="${n} ${n === 1 ? 'stella' : 'stelle'}: ${F.stelleTesto(n)}" title="${F.stelleTesto(n)}">★</button>`).join('')}
            ${vp ? `<span class="rate-testo">${F.stelleTesto(vp)}</span><button class="rate-clear" data-pia-star="0">azzera</button>` : ''}
          </div>
        </section>`; })() : ''}

        ${m.lista === 'casa' ? Divano.mostra(m, true) : ''}
        ${perche(m)}


        ${statsBlock(m)}
        ${castBlock(m)}

        ${m.lista === 'casa' && !u.seen ? '' : `<section class="d-gestione">
          <button class="d-elimina" data-act="elimina">🗑 Togli dalla libreria</button>
        </section>`}

      </div>`;

    const spazio = body.querySelector('[data-sinossi]');
    if (spazio && m.tmdbId && window.Tmdb?.film) {
      // Una sola richiesta per apertura. Un cambio di scheda invalida il riferimento DOM.
      recupero ||= window.Tmdb.film(m.tmdbId).then(f => f?.plot).catch(() => null);
      recupero.then(testo => {
        if (spazio.isConnected) spazio.textContent = testo || 'Sinossi non disponibile.';
      });
    }
    const nuovaImg = body.querySelector('.d-hero img');
    if (vecchiaImg && nuovaImg && vecchiaImg.src === nuovaImg.src && vecchiaImg.complete)
      nuovaImg.replaceWith(vecchiaImg);
  }

  /* ── i comandi in cima ─────────────────────────────────
     Sono l'unica cosa che cambia quando tocchi un tag: stanno in una
     funzione loro, così si riscrivono da soli senza tirarsi dietro
     tutta la scheda.

     Qui c'è tutto quello che decidi TU su questo film, compreso il
     cambio di lista. Prima "spostalo" era in fondo, sotto il cast: la
     decisione più comune — "al cinema no, ma a casa sì" — finiva
     nascosta dopo due schermate di facce, e l'unico bottone che
     sembrava fare quel mestiere era il popcorn, che invece fa altro.

     Il popcorn dice "ce l'ho, si guarda stasera": su un film ancora
     in sala non vuol dire niente, quindi lì non compare. */
  /* ── fino a quando è in sala, e un promemoria ───────── */
  function inSala(m) {
    if (m.statoCinema !== 'in-sala' && m.statoCinema !== 'in-verifica') return '';
    const attesa = m.statoCinema === 'in-verifica';
    const p = attesa ? null : Store.permanenza(m);
    const domani = new Date(Date.parse(Programmazione.oggi()) + 86400000).toISOString().slice(0, 10);
    const righe = attesa ? ['Programmazione non aggiornata. Verifica gli orari con la sala.']
      : ['Programmazione confermata per oggi. Le date successive non sono garantite.'];
    if (p) {
      righe.push(`Oggi in ${p.sale} ${p.sale === 1 ? 'sala' : 'sale'}. Prima presenza nello storico ${p.giorni === 1 ? 'oggi' : p.giorni + ' giorni fa'}.`);
      const fine = new Date(p.finoAl + 'T12:00:00Z').toLocaleDateString('it-IT', {
        timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long'
      });
      righe.push(`La settimana di programmazione termina ${fine}.` +
        (p.sale < p.picco ? ' Le sale sono diminuite, il film potrebbe uscire presto.' : ''));
    }
    return `<section class="d-insala">
      <h3>Fino a quando è in sala</h3>
      ${righe.map(r => `<p>${r}</p>`).join('')}
      <form class="d-promemoria" data-promemoria>
        <input type="date" required name="giorno" value="${domani}" min="${Programmazione.oggi()}" aria-label="Giorno">
        <input type="time" required name="ora" value="20:30" aria-label="Ora">
        <button class="btn btn-primary" type="submit">🔔 Promemoria</button>
      </form>
      <p class="nota">Crea un evento nel Calendario dell'iPhone con un avviso il giorno prima e tre ore prima.</p>
    </section>`;
  }

  function promemoria(m, giorno, ora) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(giorno) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(ora)) return null;
    // Milano usa UTC+1 o UTC+2. Verifica anche il salto primaverile e
    // scegli la prima occorrenza nell'ora duplicata di ottobre.
    const orologio = new Intl.DateTimeFormat('it-IT', { timeZone:'Europe/Rome', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
    const base = Date.parse(giorno + 'T' + ora + ':00Z');
    if (!Number.isFinite(base)) return null;
    const inizio = [2,1].map(h => new Date(base - h * 3600000))
      .find(d => Programmazione.oggi(d) === giorno && orologio.format(d) === ora);
    if (!inizio || inizio.getTime() <= Date.now()) return null;
    const fine = new Date(inizio.getTime() + ((Number(m.runtime) || 120) + 20) * 60000);
    const utc = d => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const encoder = new TextEncoder();
    function piega(riga) {
      let testo = '', byte = 0;
      for (const c of riga) {
        const n = encoder.encode(c).length;
        if (byte + n > 75) { testo += '\r\n '; byte = 1; }
        testo += c;
        byte += n;
      }
      return testo;
    }
    const testo = s => String(s).replace(/[\\;,]/g, x => '\\' + x).replace(/\r\n?|\n/g, '\\n');
    const sale = (m.doveSala || []).map(s => s.nome).join(', ');
    const link = (m.doveSala?.[0]?.url || '').replace(/[\r\n]/g, '');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cineteca//IT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${crypto.randomUUID()}@cineteca`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART:${utc(inizio)}`, `DTEND:${utc(fine)}`,
      `SUMMARY:${testo('🎬 ' + m.title + ' al cinema')}`,
      `DESCRIPTION:${testo((sale ? 'Dove: ' + sale + '\n' : '') + 'Controlla gli orari prima di uscire.')}`,
      ...(link ? [`URL:${link}`] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', `DESCRIPTION:${testo('Domani: ' + m.title)}`, 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT3H', `DESCRIPTION:${testo('Stasera: ' + m.title)}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''].map(piega).join('\r\n');
    const nome = m.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) + '.ics';
    const a2 = document.createElement('a');
    a2.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a2.download = nome;
    document.body.append(a2); a2.click(); a2.remove();
    setTimeout(() => URL.revokeObjectURL(a2.href), 30000);
    return ics;
  }

  function comandi(m) {
    const u = m.user;
    const aCasa = m.lista === 'casa';
    const puoSpostare = m.listaScelta === 'cinema' || (aCasa && m.statoCinema);

    return `<div class="d-actions">
      ${m.trailer ? `<a class="btn btn-primary" href="${F.esc(m.trailer)}" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8V4z"/></svg> Guarda il trailer</a>` : ''}
      <button class="btn btn-ghost${u.seen ? ' btn-on' : ''}" data-act="seen">
        <svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>
        ${u.seen ? 'Visto' : 'Segna come visto'}
      </button>
      ${puoSpostare && !(m.listaScelta === 'cinema' && !aCasa) ? `<button class="btn btn-ghost" data-act="sposta">
        <span class="btn-emoji">${m.listaScelta === 'cinema' ? '🛋️' : '🎟️'}</span>
        ${m.listaScelta === 'cinema' ? 'Tienilo in Da vedere' : 'Rimettilo al cinema'}
      </button>` : ''}
      ${u.seen ? F.bottoneDivano('data-act="rewatch"', u.rewatch)
        : aCasa ? F.bottoneDivano('data-act="togli-divano"', true, 'Togli dal divano')
        : puoSpostare ? F.bottoneDivano('data-act="sposta"') : ''}
    </div>`;
  }

  /* Ridisegna il minimo indispensabile.

     Riscrivere l'intera scheda a ogni tocco significa buttare via il
     <img> della locandina e ricrearlo: il browser riparte da un
     riquadro vuoto e la pagina sbatte le palpebre. Per
     "voglio rivederlo" cambiano solo i bottoni, e solo quelli tocco. */
  function aggiorna(soloComandi = false) {
    const m = Store.byId(currentId);
    if (!m) return close();

    if (soloComandi) {
      const zona = body.querySelector('.d-actions');
      if (zona) { zona.outerHTML = comandi(m); return; }
    }
    render();
  }

  /* ── su un film già visto: dove andare adesso ──────────
     Propone titoli che NON hai in libreria, agganciandosi
     al tuo voto. Se l'hai detestato, tacere è meglio che
     insistere con altri film uguali. */
  function scoperte(m) {
    const pool = (m.scoperte || []).filter(s => !Store.haFilm(s.tmdbId) && !Store.scartato(s.tmdbId));
    if (!pool.length) return '';

    const voto = m.user.myRating;
    if (voto && voto <= 2) return '';

    // Le altre interpretazioni degli attori parlano più dei "film simili".
    const ordinate = [...pool].sort((a, b) =>
      (b.tipo === 'attore') - (a.tipo === 'attore') || (b.votanti || 0) - (a.votanti || 0));
    const scelte = ordinate.slice(0, 3);

    const conAttore = scelte.find(s => s.tipo === 'attore');
    const titolo = !voto ? 'Visto questo, potresti andare qui'
      : voto >= 5 ? 'Se lo hai amato'
      : voto === 4 ? 'Se ti è piaciuto'
      : 'Restando da queste parti';

    const apertura = voto >= 4 && conAttore
      ? `Non perderti un'altra interpretazione di <b>${F.esc(conAttore.attore)}</b>.`
      : voto >= 4
        ? 'Questi tre gli somigliano, e non ce li hai in libreria.'
        : 'Tre titoli vicini che non hai ancora in lista.';

    return `<section class="d-section">
      <h4>${F.esc(titolo)}</h4>
      <p class="d-scoperte-intro">${apertura}</p>
      <div class="scoperte">
        ${scelte.map(s => `
          <a class="scop" href="https://www.themoviedb.org/movie/${s.tmdbId}"
             target="_blank" rel="noopener">
            <span class="scop-ph">${s.poster
              ? `<img src="${F.profilo(s.poster, 'w185')}" alt="" loading="lazy">` : ''}</span>
            <span class="scop-body">
              <b>${F.esc(s.titolo)}</b>
              <span class="scop-meta">${s.anno || '—'}${s.voto ? ` · ${s.voto.toFixed(1)}` : ''}</span>
              <span class="scop-perche">${s.tipo === 'attore'
                ? `con ${F.esc(s.attore)}` : 'stessa famiglia'}</span>
            </span>
          </a>`).join('')}
      </div>
    </section>`;
  }

  /* Solo per i film che non hai ancora visto: su quelli visti
     il posto del consiglio lo prende il tuo giudizio. */
  function perche(m) {
    if (m.user.seen) return scoperte(m);
    const tutti = Store.all();
    const p = Consiglia.perche(m, tutti);
    const c = Consiglia.contro(m, tutti);

    /* Il dubbio va detto accanto all'entusiasmo, non al posto suo:
       due riquadri, e decidi tu a quale dei due credere. */
    const dubbio = !c ? '' : `<section class="d-perche d-contro">
      <span class="d-perche-et">Ci penserei</span>
      <p class="d-perche-frase">${c.frase}</p>
    </section>`;

    // Qui la trama sta già nella scheda, poco più sotto: il gancio
    // sarebbe un doppione. Se non c'è un legame con la tua libreria
    // da raccontare, questo riquadro non ha niente da dire.
    if (!p || !p.frase) return dubbio;

    return `<section class="d-perche${p.redazione ? ' d-perche-red' : ''}">
      <span class="d-perche-et">Ti piacerà perché</span>
      <p class="d-perche-frase">${p.frase}</p>
      ${p.vibes?.length ? `<div class="d-vibes"><span class="d-vibes-et">Stesse vibes di</span>${
        p.vibes.map(v => `<span class="fact">${F.esc(v)}</span>`).join('')}</div>` : ''}
      ${p.nota ? `<p class="d-perche-nota">${F.esc(p.nota)}</p>` : ''}
      ${p.dopo?.length ? `<div class="d-dopo">
        <span class="d-dopo-et">${m.user.seen || (F.giorniA(m.releaseDate) ?? 1) <= 0 ? 'Dopo la sala' : 'Prima e dopo'}</span>
        ${p.dopo.map(d => `<div class="d-dopo-voce">
          <span class="d-dopo-tipo">${F.esc(ICONE_DOPO[d.tipo] || '·')} ${F.esc(d.tipo || '')}</span>
          <b>${F.esc(d.titolo)}</b>
          ${d.perche ? `<span class="d-dopo-perche">${F.esc(d.perche)}</span>` : ''}
        </div>`).join('')}
      </div>` : ''}
      ${p.caveat || p.pratico ? `<p class="d-perche-coda">${
        [p.caveat, p.pratico].filter(Boolean).join(' ')}</p>` : ''}
    </section>` + dubbio;
  }

  const ICONE_DOPO = { film: '🎬', libro: '📖', serie: '📺', documentario: '🎥', colonna: '🎵', 'colonna sonora': '🎵', fumetto: '💬', podcast: '🎙', album: '🎵' };

  /* ── la trama ───────────────────────────────────────────
     Quella della redazione quando c'è: dice di cosa parla il film
     senza raccontarlo, e c'è anche per i film che TMDB lascia vuoti.
     Altrimenti le righe di TMDB, che sono meglio di niente. */
  function trama(m) {
    const s = Schede.get(m.id);
    const testo = s?.trama || m.plot || m.trama ||
      Streaming.catalogo().find(f => f.tmdbId === m.tmdbId)?.plot ||
      Swipe.tutti().find(f => f.tmdbId === m.tmdbId)?.trama;
    if (!testo) return m.tmdbId && window.Tmdb?.film
      ? '<section class="d-section"><h4>Trama</h4><p class="d-plot" data-sinossi>Caricamento…</p></section>' : '';
    const paragrafi = testo.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    return `<section class="d-section">
      <h4>Trama</h4>
      ${paragrafi.map(x => `<p class="d-plot">${F.esc(x)}</p>`).join('')}
    </section>`;
  }

  /* ── chi di questo film hai già incrociato ─────────────
     Sta sopra il cast: prima chi conosci, poi tutti gli altri. */
  function legami(m) {
    const voci = Persone.legame(m, Store.all()).slice(0, 3);
    if (!voci.length) return '';

    const frase = voci.map(v => {
      const n = v.p.visti.length;
      return `<button class="lega" data-persona="${F.esc(v.nome)}">${F.esc(v.nome)}<i>${
        n === 1 ? '1 film' : `${n} film`}${
        v.p.votoMedio ? ` · ${'★'.repeat(Math.round(v.p.votoMedio))}` : ''}</i></button>`;
    }).join('');

    return `<p class="d-legami">
      <span class="d-legami-et">Li hai già incrociati</span>
      ${frase}
    </p>`;
  }

  function statsBlock(m) {
    const cells = [
      m.rtScore != null && { v: `${m.rtScore}%`, l: 'Rotten Tomatoes', cls: m.rtScore >= 60 ? 'stat-good' : 'stat-rotten' },
      m.imdbRating && { v: m.imdbRating.toFixed(1), l: 'IMDb', cls: 'stat-hot' },
      // Un voto senza sapere in quanti l'hanno dato non si può pesare:
      // 5.5 su settemila persone e 7.3 su nove non sono lo stesso dato.
      m.imdbVotes && { v: m.imdbVotes.toLocaleString('it-IT'), l: 'votanti IMDb' },
      m.metascore != null && { v: String(m.metascore), l: 'Metacritic' },
      m.tmdbRating && { v: m.tmdbRating.toFixed(1), l: 'voto TMDB', cls: 'stat-good' },
      m.tmdbVotes  && { v: m.tmdbVotes.toLocaleString('it-IT'), l: 'votanti TMDB' },
      // L'indice TMDB grezzo non dice niente: conta la posizione fra i tuoi film.
      (() => {
        if (!m.popularity) return null;
        const cl = Store.all().filter(x => x.popularity).sort((a, b) => b.popularity - a.popularity);
        const pos = cl.findIndex(x => x.id === m.id) + 1;
        return pos ? { v: `${pos}°`, l: `più chiacchierato dei tuoi ${cl.length}` } : null;
      })(),
      F.durata(m.runtime) && { v: F.durata(m.runtime), l: 'durata', cls: 'stat-accent' },
      F.soldi(m.budget)  && { v: F.soldi(m.budget),  l: 'budget', cls: 'stat-hot' },
      F.soldi(m.revenue) && { v: F.soldi(m.revenue), l: 'incasso', cls: 'stat-good' },
      m.releaseDate && { v: String(F.giorniA(m.releaseDate)), l: 'giorni all\'uscita', cls: 'stat-accent' }
    ].filter(Boolean);

    if (!cells.length) return '';
    return `<section class="d-section">
      <h4>Numeri</h4>
      <div class="d-stats">
        ${cells.map(c => `<div class="stat ${c.cls || ''}"><b>${F.esc(c.v)}</b><span>${F.esc(c.l)}</span></div>`).join('')}
      </div>
    </section>`;
  }

  function castBlock(m) {
    const people = (m.castDetail && m.castDetail.length)
      ? m.castDetail
      : m.cast.map(nome => ({ name: nome, character: null, profile: null }));
    if (!people.length) return '';

    return `<section class="d-section">
      <h4>Cast</h4>
      ${legami(m)}
      <div class="cast">
        ${people.slice(0, 12).map(p => {
          const img = F.profilo(p.profile);
          return `<figure>
            <div class="ph">${img
              ? `<img src="${img}" alt="" loading="lazy">`
              : `<i>${F.esc(F.iniziali(p.name))}</i>`}</div>
            <b>${F.esc(p.name)}</b>
            ${p.character ? `<span>${F.esc(p.character)}</span>` : ''}
          </figure>`;
        }).join('')}
      </div>
    </section>`;
  }

  /* ── interazioni ─────────────────────────────────────── */
  sheet.addEventListener('submit', e => {
    e.preventDefault();
    const form = e.target;
    if (!form.matches('[data-promemoria]') || !form.reportValidity()) return;
    const m = Store.byId(currentId);
    if (m && !promemoria(m, form.giorno.value, form.ora.value))
      Avviso.mostra('Scegli una data e un’ora future valide in Italia.');
  });
  sheet.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return close();

    const piaStar = e.target.closest('[data-pia-star]');
    if (piaStar) {
      const m = Store.byId(currentId);
      if (m) Coppia.votaPia(m, Number(piaStar.dataset.piaStar));
      return render();
    }
    const star = e.target.closest('[data-star]');
    if (star) { Store.setRating(currentId, Number(star.dataset.star)); return render(); }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    // "Visto" cambia mezza scheda (il consiglio lascia il posto al voto),
    // gli altri due cambiano solo il proprio bottone.
    if (btn.dataset.act === 'seen')    { Store.toggleSeen(currentId);    aggiorna(); }
    if (btn.dataset.act === 'rewatch') { Store.toggleRewatch(currentId); aggiorna(true); }
    if (btn.dataset.act === 'pronto')  { Store.togglePronto(currentId);  aggiorna(true); }
    if (btn.dataset.act === 'sposta') {
      const m = Store.byId(currentId);
      Store.spostaIn(currentId, m.listaScelta === 'cinema' ? 'casa' : 'cinema');
      // Cambia anche quali comandi hanno senso (il popcorn compare o
      // sparisce), quindi qui serve il ridisegno intero.
      aggiorna();
    }
    if (btn.dataset.act === 'elimina' || btn.dataset.act === 'togli-divano') {
      const m = Store.byId(currentId);
      if (btn.dataset.act === 'togli-divano' && m.user.seen) return;
      Store.rimuovi(currentId);
      close();
      // Un ripensamento capita: lascio una via d'uscita per qualche secondo.
      Avviso.mostra(`<b>${F.esc(m.title)}</b> ${btn.dataset.act === 'togli-divano' ? 'tolto dal divano' : 'tolto dalla libreria'}`, 'Annulla',
        () => Store.ripristina(m.id));
    }
  });

  return { open, close, isOpen, promemoria };
})();
