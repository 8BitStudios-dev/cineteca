/* ══════════════════════════════════════════════════════════
   perte.js — la scheda dei consigli

   Mostra il ritratto del tuo gusto e la coda riordinata,
   ogni titolo accompagnato dal motivo per cui è lì.
   ══════════════════════════════════════════════════════════ */

const PerTe = (() => {
  const root = document.getElementById('perte');

  /* Estrazione del giorno: pesca a caso ma resta identica per tutta
     la giornata, così l'app non cambia sotto le dita mentre la usi,
     e domani propone altro. */
  function pescaOggi(lista, quanti, sale = '') {
    if (lista.length <= quanti) return lista;

    const oggi = new Date().toISOString().slice(0, 10) + sale;
    let seme = [...oggi].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const caso = () => (seme = (seme * 1664525 + 1013904223) >>> 0) / 4294967296;

    const mazzo = [...lista];
    for (let i = mazzo.length - 1; i > 0; i--) {
      const j = Math.floor(caso() * (i + 1));
      [mazzo[i], mazzo[j]] = [mazzo[j], mazzo[i]];
    }
    return mazzo.slice(0, quanti);
  }

  function render() {
    try { disegna(); }
    catch (err) {
      console.error('Consigli non disegnabili:', err);
      root.innerHTML = `<p class="empty">I consigli non si sono caricati.<br><small>${F.esc(err.message)}</small></p>`;
    }
  }

  function disegna() {
    const tutti = Store.all();
    const esito = Consiglia.classifica(tutti, { quanti: 10 });

    if (!esito.pronti) {
      const preferenze = Consiglia.preferenze();
      const suggeriti = tutti.filter(m => !m.user.seen)
        .sort((a,b) => preferenze.punti(b) - preferenze.punti(a)).slice(0,3);
      const generi = Store.profilo().generi;
      root.innerHTML = `<h2>Stasera per te</h2>
        ${generi.length ? `<p class="nota">I tuoi generi · ${F.esc(generi.join(' · '))}</p>` : ''}
        ${suggeriti.length ? `<div class="scelte">${suggeriti.map(film =>
          `<button class="scelta" data-open="${F.esc(film.id)}">
            ${film.poster ? `<img alt="" src="${F.esc(F.poster(film,'w342'))}">` : ''}
            <span><strong>${F.esc(film.title)}</strong>${F.esc(preferenze.motivo(film) || film.director || '')}</span>
          </button>`).join('')}</div>` : ''}
        <p class="nota">Segna tre film come visti per iniziare a costruire il tuo ritratto.</p>
        <button class="btn btn-primary" data-status="scopri">Scopri le uscite</button>`;
      return;
    }

    const percorsi = atmosfere(tutti);
    // Pesco fra i primi dieci per affinità, non fra tutti: resta
    // una proposta sensata, ma cambia faccia ogni giorno.
    const divano = pescaOggi(
      Consiglia.classifica(tutti, { lista: 'casa', quanti: 10 }).voci, 3, 'divano');

    const consigli = divano.length ? divano : esito.voci.slice(0, 3);
    root.innerHTML = Prossimo.sezione(render) + `<h2>Stasera per te</h2><div class="scelte">${consigli.map(({film}) => {
      const p = Consiglia.perche(film, tutti);
      const motivo = p?.vibes?.length ? 'Ricorda ' + p.vibes.slice(0, 2).join(' e ')
        : p?.gancio?.umore || film.director;
      return `<button class="scelta" data-open="${F.esc(film.id)}">
        ${film.poster ? `<img alt="" src="${F.esc(F.poster(film,'w342'))}">` : ''}
        <span><small>${F.esc([film.genres[0], F.durata(film.runtime)].filter(Boolean).join(' · '))}</small>
        <strong>${F.esc(film.title)}</strong>${F.esc(motivo || '')}</span>
      </button>`;
    }).join('')}</div>` + percorsi +
      [['I tuoi gusti', ritratto(esito.profilo, esito.visti) + affinita(tutti)],
       ['Recuperi su misura', recuperi()],
       ['Da rivedere', daRivedere(tutti)], ['Attori e registi', Persone.sezione(tutti)],
       ['Fuori dai soliti generi', Ciechi.sezione(tutti)], ['Su cui riflettere', cipenserei(tutti)]
      ].filter(([,html]) => html).map(([nome,html]) =>
        `<details class="extra-perte"><summary>${nome}</summary>${html}</details>`).join('');
  }

  /* ── i titoli su cui hai dei dubbi ────────────────────
     Sta dopo i consigli, non prima: la scheda serve a decidere
     cosa guardare, non a farti sentire in colpa per la lista.
     Ma una coda che cresce all'infinito non la guarda nessuno,
     e qualcuno deve pur dire quali togliere. */
  function cipenserei(tutti) {
    const voci = tutti.filter(m => !m.user.seen)
      .map(m => ({ m, c: Consiglia.contro(m, tutti) }))
      .filter(x => x.c && x.c.forte)
      .sort((a, b) => a.c.punti - b.c.punti)
      .slice(0, 3);
    if (!voci.length) return '';

    return `<section class="s-block">
      <h3>Ci penserei</h3>
      <div class="consigli">
        ${voci.map(({ m, c }) => `<button class="cons cons-contro" data-open="${F.esc(m.id)}">
          <span class="cons-ph">${F.poster(m, 'w185')
            ? `<img src="${F.poster(m, 'w185')}" alt="" loading="lazy">` : ''}</span>
          <span class="cons-body">
            <b>${F.esc(m.title)}</b>
            <span class="cons-meta">${F.esc(F.dataBreve(m.releaseDate))}${
              m.genres[0] ? ` · ${F.esc(m.genres[0])}` : ''}</span>
            <span class="cons-contra">${c.frase}</span>
          </span>
        </button>`).join('')}
      </div>
      <p class="nota">Titoli che, stando ai tuoi voti, rischiano di deluderti.
      Non è un verdetto: se lo apri e ti smentisce, tanto meglio.</p>
    </section>`;
  }

  /* ── recuperi dal mazzo dello swipe ─────────────────────
     Film dal 1980 che non hai visto (o che hai scorso a sinistra)
     e che somigliano a quelli a cui hai dato più stelle. */
  function recuperi() {
    if (!Swipe.pronto()) {
      Swipe.carica().then(() => { if (Swipe.pronto() && document.getElementById('view-perte').classList.contains('is-active')) render(); });
      return '';
    }
    const voci = Swipe.recuperi(6);
    if (!voci.length) return '';
    return `<section class="s-block"><div class="consigli">
      ${voci.map(({ film: f, motivi }) => `<div class="cons">
        <span class="cons-ph">${f.poster ? `<img src="${F.esc(F.poster(f, 'w185'))}" alt="" loading="lazy">` : ''}</span>
        <span class="cons-body">
          <b>${F.esc(f.title)}</b>
          <span class="cons-meta">${F.esc([(f.release || '').slice(0, 4), f.director, f.genres?.[0]].filter(Boolean).join(' · '))}</span>
          ${Swipe.critica(f)}
          ${motivi[0] ? `<span class="cons-contra">${F.esc(motivi[0][0].toUpperCase() + motivi[0].slice(1))}</span>` : ''}
          <button class="btn btn-ghost" data-recupero="${f.tmdbId}">+ Sul divano</button>
        </span>
      </div>`).join('')}
    </div><p class="nota">Dal mazzo dello swipe: film che non hai segnato come visti, scelti sui tuoi voti.</p></section>`;
  }

  root.addEventListener('click', e => {
    const btn = e.target.closest('[data-recupero]');
    if (!btn) return;
    const id = Number(btn.dataset.recupero);
    const voce = Swipe.recuperi(50).find(v => v.film.tmdbId === id);
    if (!voce || Store.haFilm(id)) return;
    const aggiunto = Store.aggiungi(Swipe.perLibreria(voce.film), 'casa');
    Avviso.mostra(`${F.esc(voce.film.title)} aggiunto al divano`, 'Annulla', () => Store.disfaAggiunta(aggiunto));
  });

  /* ── i film che aspetti di rivedere ──────────────────── */
  function daRivedere(tutti) {
    const voci = tutti.filter(m => m.user.rewatch);
    if (!voci.length) return '';

    // Chi hai segnato pronto viene prima: è quello che puoi rivedere stasera.
    const guardabile = m => m.user.pronto;
    const disponibili = pescaOggi(voci.filter(guardabile), 3, 'rivedere');
    const attesa = pescaOggi(voci.filter(m => !guardabile(m)), 3 - disponibili.length, 'attesa');

    const riga = m => `<button class="cons" data-open="${F.esc(m.id)}">
      <span class="cons-ph">${F.poster(m, 'w185')
        ? `<img src="${F.poster(m, 'w185')}" alt="" loading="lazy">` : ''}</span>
      <span class="cons-body">
        <b>${F.esc(m.title)}</b>
        <span class="cons-meta">${F.esc(F.dataBreve(m.releaseDate))}${
          m.user.myRating ? ` · ${'★'.repeat(m.user.myRating)}` : ''}</span>
        <span class="cons-perche">${m.user.pronto
          ? '🍿 pronto da rivedere' : 'da recuperare'}</span>
      </span>
      <span class="cons-punti">${m.user.pronto ? '🍿' : '↻'}</span>
    </button>`;

    return `<section class="s-block">
      <h3>Da rivedere</h3>
      <div class="consigli">
        ${[...disponibili, ...attesa].map(riga).join('')}
      </div>
      <p class="nota">${voci.length > 3
        ? `Tre pescati fra i ${voci.length} che vuoi rivedere, diversi ogni giorno. `
        : ''}Quelli che hai segnato pronti vengono per primi.</p>
    </section>`;
  }

  /* ── chi sei, secondo i tuoi film ────────────────────── */
  function ritratto(p, quanti) {
    const r = Consiglia.ritratto(p);
    const frase = [];

    // Elenco all'italiana: virgole e una "e" prima dell'ultimo.
    const elenca = (voci, mappa = x => x) => {
      const l = voci.map(v => `<b>${F.esc(mappa(v))}</b>`);
      return l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0];
    };

    if (r.generi.length)
      frase.push(`ti muovi soprattutto tra ${elenca(r.generi, g => g.nome.toLowerCase())}`);
    if (r.registi.length)
      frase.push(`torni volentieri da ${elenca(r.registi, x => x.nome)}`);
    if (r.durata)
      frase.push(`la tua misura è <b>${F.durata(r.durata)}</b>`);

    const scarto = r.scarto == null ? null
      : r.scarto > 8  ? `Sei più generoso della critica, di circa ${r.scarto} punti su cento.`
      : r.scarto < -8 ? `Sei più severo della critica, di circa ${Math.abs(r.scarto)} punti su cento.`
      : 'I tuoi voti seguono la critica da vicino.';

    return `<section class="ritratto">
      <span class="ph-kicker">Il tuo ritratto</span>
      <p class="ritratto-frase">Su ${quanti} film, ${frase.join('; ')}.</p>
      ${scarto ? `<p class="nota">${scarto}</p>` : `<p class="nota">Vota qualche film con le stelle e il ritratto diventerà molto più preciso.</p>`}
      ${r.attori.length ? `<div class="ritratto-tag">
        ${r.attori.map(a => `<span class="fact">${F.esc(a.nome)}</span>`).join('')}
      </div>` : ''}
    </section>`;
  }

  /* ── la coda riordinata ──────────────────────────────── */
  function affinita(tutti) {
    const con = tutti.filter(m => m.user.seen && m.user.myRating
      && (m.rtScore != null || m.metascore != null));
    if (con.length < 3) return '';

    const voci = con.map(m => {
      const c = [m.rtScore, m.metascore].filter(x => x != null);
      const critica = Math.round(c.reduce((a, b) => a + b, 0) / c.length);
      const mio = F.stellePercento(m.user.myRating);
      return { m, mio, critica, delta: Math.round(mio - critica) };
    }).sort((a, b) => b.delta - a.delta);

    return `<section class="s-block">
      <h3>Tu contro la critica</h3>
      <div class="s-panel">
        ${Chart.manubri(
          voci.map(v => ({ id: v.m.id, titolo: v.m.title, mio: Math.round(v.mio), critica: v.critica })),
          [{ chiave: 'mio', nome: 'il tuo voto', colore: '#FED035' },
           { chiave: 'critica', nome: 'la critica', colore: '#01E3FC' }]
        )}
        <p class="nota">In cima i film che hai amato più della critica,
        in fondo quelli su cui sei stato più duro.
        ${voci[0].delta > 10 ? `Il tuo caso più clamoroso è <b>${F.esc(voci[0].m.title)}</b>.` : ''}</p>
      </div>
    </section>`;
  }

  // Ogni atmosfera apre un titolo diverso della propria lista.
  function atmosfere(tutti) {
    const scelte = new Set();
    const gruppi = [
      ['Mondi lontani', ['Fantascienza', 'Fantasy']],
      ['Brividi al buio', ['Horror', 'Thriller']],
      ['Storie di vita', ['Dramma', 'Romance']],
      ['A tutta velocità', ['Azione', 'Avventura']]
    ];
    const schede = gruppi.map(([nome, generi], i) => {
      const film = tutti.filter(m => !m.user.seen && !scelte.has(m.id)
        && (m.backdrop || m.poster) && m.genres.some(g => generi.includes(g)));
      const [m] = pescaOggi(film, 1, nome);
      if (!m) return '';
      scelte.add(m.id);
      return `<button class="atmosfera tono-${i}" data-open="${F.esc(m.id)}">
        <img alt="" src="${F.esc(F.backdrop(m, 'w780') || F.poster(m))}">
        <strong>${nome}</strong><span>${F.esc(m.title)}</span>
      </button>`;
    }).join('');
    return schede ? `<h2>Che serata vuoi?</h2><div class="atmosfere">${schede}</div>` : '';
  }

  return { render };
})();
