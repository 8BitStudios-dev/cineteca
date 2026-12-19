/* ══════════════════════════════════════════════════════════
   cercatmdb.js — la ricerca che va oltre il catalogo

   Quando cerchi, sotto ai risultati della Cineteca compaiono i
   film di tutto TMDB: anche il piccolo film italiano che nessuna
   lista pubblica conosce. Un tocco lo scarica per intero (regia,
   cast, trama, trailer) e lo mette fra i film da vedere.
   ══════════════════════════════════════════════════════════ */
const CercaTmdb = (() => {
  const box = document.getElementById('tmdb-ricerca');
  let ultima = '', timer = null, risultati = [], stato = 'vuoto';

  const anno = r => (r.release || '').slice(0, 4);

  // Un film già in cineteca e già visto si può rimettere Sul divano.
  function rivedibile(tmdbId) {
    const m = Store.tutti().find(x => x.tmdbId === tmdbId);
    if (!m?.user.seen) return '<span class="nota">Già nella tua cineteca</span>';
    if (m.user.rewatch) return '<span class="nota">Già Sul divano, da rivedere</span>';
    return `<button class="btn btn-primary" data-tmdb-rivedi="${F.esc(m.id)}">🛋️ Rimetti Sul divano</button>`;
  }

  function disegna() {
    if (!box) return;
    if (!ultima) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    const titolo = '<h3 class="mese">Su TMDB</h3>';
    if (stato === 'carico') { box.innerHTML = titolo + '<p class="nota">Cerco nel database di TMDB…</p>'; return; }
    if (stato === 'errore') { box.innerHTML = titolo + '<p class="nota">La ricerca su TMDB non risponde. Riprova tra poco.</p>'; return; }
    if (!risultati.length) { box.innerHTML = titolo + '<p class="nota">Nessun film trovato su TMDB.</p>'; return; }
    const oggi = new Date().toISOString().slice(0, 10);
    box.innerHTML = titolo + risultati.map(r => {
      const presente = Store.haFilm(r.tmdbId);
      const futuro = r.release && r.release > oggi;
      return `<article class="tmdb-voce">
        <div class="tmdb-poster">${r.poster ? `<img loading="lazy" alt="" src="${F.esc(F.poster(r, 'w185'))}" onerror="this.remove()">` : ''}</div>
        <div class="tmdb-testo">
          <h4>${F.esc(r.title)}${anno(r) ? ` <small>${anno(r)}</small>` : ''}</h4>
          ${r.originalTitle && r.originalTitle !== r.title ? `<p class="tmdb-originale">${F.esc(r.originalTitle)}</p>` : ''}
          ${r.plot ? `<p>${F.esc(F.tramaBreve(r.plot, 220))}</p>` : ''}
          <div class="tmdb-azioni">${presente ? rivedibile(r.tmdbId) : `
            <button class="btn btn-primary" data-tmdb-aggiungi="${r.tmdbId}" data-lista="${futuro ? 'cinema' : 'casa'}">+ ${futuro ? 'Al cinema' : 'Sul divano'}</button>
            <button class="btn btn-ghost" data-tmdb-aggiungi="${r.tmdbId}" data-lista="visto">✓ Visto</button>
            ${futuro ? '' : `<button class="btn btn-ghost" data-tmdb-aggiungi="${r.tmdbId}" data-lista="visto" data-rivedi>↻ Visto, da rivedere</button>`}`}
            <a class="btn btn-ghost" target="_blank" rel="noopener" href="https://www.themoviedb.org/movie/${Number(r.tmdbId)}">TMDB</a>
          </div>
        </div>
      </article>`;
    }).join('');
  }

  async function cerca(testo) {
    stato = 'carico'; disegna();
    try {
      const trovati = await window.Tmdb.cerca(testo);
      if (testo !== ultima) return;
      risultati = trovati; stato = 'pronto';
    } catch {
      if (testo !== ultima) return;
      stato = 'errore';
    }
    disegna();
  }

  function mostra(query) {
    const testo = (query || '').trim();
    if (!window.Tmdb || testo.length < 3) {
      ultima = ''; clearTimeout(timer); disegna(); return;
    }
    if (testo === ultima) { disegna(); return; }
    ultima = testo; clearTimeout(timer);
    timer = setTimeout(() => cerca(testo), 450);
  }

  box?.addEventListener('click', async e => {
    const riv = e.target.closest('[data-tmdb-rivedi]');
    if (riv) { Store.toggleRewatch(riv.dataset.tmdbRivedi); Avviso.mostra('Rimesso Sul divano'); return disegna(); }
    const btn = e.target.closest('[data-tmdb-aggiungi]');
    if (!btn || btn.disabled) return;
    const id = Number(btn.dataset.tmdbAggiungi);
    btn.disabled = true; btn.textContent = 'Aggiungo…';
    try {
      const film = await window.Tmdb.film(id);
      if (!film?.tmdbId) throw new Error('scheda vuota');
      const aggiunto = Store.aggiungi(film, btn.dataset.lista);
      if ('rivedi' in btn.dataset && !Store.byId(aggiunto)?.user.rewatch) Store.toggleRewatch(aggiunto);
      Avviso.mostra(`${F.esc(film.title)} aggiunto`, 'Annulla', () => Store.disfaAggiunta(aggiunto));
    } catch {
      btn.disabled = false; btn.textContent = 'Riprova';
    }
    disegna();
  });

  return { mostra };
})();
