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
    // Stasera per te è confluito in Il tuo prossimo film: i film già Sul divano
    // stanno in testa, poi le novità. Il filtro li separa.
    const libreria = [...consigli, ...Consiglia.classifica(tutti, { lista: 'casa', quanti: 10 }).voci]
      .map(v => v.film).filter((m, i, a) => a.findIndex(x => x.id === m.id) === i);
    root.innerHTML = Prossimo.sezione(render, libreria) + percorsi +
      [['I tuoi gusti', Gusti.sezione(tutti, esito.profilo)],
       ['Da rivedere', daRivedere(tutti)], ['Attori e registi', Persone.sezione(tutti)]
      ].filter(([,html]) => html).map(([nome,html]) =>
        `<details class="extra-perte"><summary>${nome}</summary>${html}</details>`).join('');
  }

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
