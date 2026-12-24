const Uscite = (() => {
  const box = document.querySelector('#uscite');
  const elenco = box.querySelector('.uscite-elenco');
  const altri = box.querySelector('.uscite-altre');
  let film = [];
  let presentazioni = {};
  let ricerca = '';
  let limite = 6;
  let stato = 'caricamento';

  // Integra il calendario con il catalogo locale, senza duplicare le riedizioni.
  let proposte = new Map();
  function candidati() {
    const indice = new Map();
    for (const m of [...Store.catalogo(), ...film]) {
      if (Number.isSafeInteger(m.tmdbId) && m.tmdbId > 0) indice.set(m.tmdbId, m);
    }
    for (const m of Store.all()) indice.delete(m.tmdbId);
    return indice;
  }

  /* Lo stesso motore dei consigli: generi, registi, attori, paesi e
     voti bassi. Senza almeno tre film visti si ripiega sulle preferenze
     dichiarate nel profilo. */
  function gusto(lista) {
    const base = Consiglia.preferenze();
    const voti = Consiglia.perGusto(lista);
    if (!voti) return base;
    const indice = new Map(voti.map(v => [v.film.tmdbId, v]));
    return {
      punti: m => indice.get(m.tmdbId)?.punti ?? 0,
      motivo: m => {
        const motivi = indice.get(m.tmdbId)?.motivi || [];
        return motivi.length ? motivi.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : base.motivo(m);
      }
    };
  }

  let ultimoElenco;
  function render() {
    if (box.hidden) return;
    const oggi = Programmazione.oggi();
    proposte = candidati();
    const disponibili = [...proposte.values()].filter(m => !Store.scartato(m.tmdbId)
      && (ricerca ? [m.title, m.originalTitle, m.director, ...(m.cast || [])].some(v =>
          (typeof v === 'string' ? v : v?.name)?.toLocaleLowerCase('it').includes(ricerca))
        : Store.inProgrammazione(m) || (m.suggeribile !== false && m.releaseFonte === 'IT' && m.release > oggi)));
    const preferenze = gusto(disponibili);
    disponibili.sort((a, b) => {
      const sala = Number(Store.inProgrammazione(b)) - Number(Store.inProgrammazione(a));
      const data = (a.release || '9999').localeCompare(b.release || '9999');
      const affinita = preferenze.punti(b) - preferenze.punti(a);
      return sala || (Store.inProgrammazione(a) ? affinita || data : data || affinita)
        || a.title.localeCompare(b.title, 'it');
    });
    altri.textContent = ricerca ? 'Altri risultati' : 'Mostra altre uscite';
    const testo = { caricamento: 'Caricamento delle uscite…', errore: 'Calendario non disponibile. Riapri Scopri per riprovare.',
      pronto: ricerca ? 'Nessun altro titolo nel catalogo.' : 'Hai esaminato tutte le uscite disponibili.' };
    let gruppo;
    const html = disponibili.slice(0, limite).map(m => {
      const orari = Store.statoSale(m) === 'in-verifica' ? 'Orari in attesa' : 'In sala oggi';
      const periodo = Store.inProgrammazione(m) ? '' : m.release
        ? new Date(m.release + 'T12:00:00').toLocaleDateString('it-IT', {month:'long',year:'numeric'})
        : 'Da definire';
      const intestazione = periodo && periodo !== gruppo && !ricerca
        ? `<h3 class="mese">${F.esc(periodo)}</h3>` : '';
      gruppo = periodo;
      const immagine = F.poster(m, 'w342');
      const data = Store.inProgrammazione(m) ? orari : m.release ? F.dataLunga(new Date(m.release + 'T00:00:00')) : 'Data da definire';
      const lista = Store.inProgrammazione(m) || m.release > oggi ? 'cinema' : 'casa';
      const presentazione = presentazioni[`tmdb-${m.tmdbId}`];
      const trama = presentazione?.trama || m.plot || '';
      // La prima frase resta visibile; il seguito compare solo nei dettagli.
      const testoTrama = trama.trim();
      const fineFrase = testoTrama.search(/[.!?](?=\s|$)/);
      const breve = fineFrase < 0 ? testoTrama : testoTrama.slice(0, fineFrase + 1);
      const seguito = fineFrase < 0 ? '' : testoTrama.slice(fineFrase + 1).trim();
      const motivo = presentazione?.contesto || '';
      const interpreti = (m.cast || []).map(c => typeof c === 'string' ? c : c.name);
      const cast = interpreti.slice(0, 2).join(', ');
      const dati = [...m.genres.slice(0, 2), m.runtime && F.durata(m.runtime)].filter(Boolean);
      return `${intestazione}<article class="uscita">
        ${immagine ? `<img class="uscita-luce" loading="lazy" src="${F.esc(immagine)}" alt="" onerror="this.remove()">` : ''}
          <div class="uscita-poster">${immagine ? `<img loading="lazy" src="${F.esc(immagine)}" alt="" onerror="this.remove()">` : ''}</div>
          <div class="uscita-info">
            <small class="${Store.inProgrammazione(m) ? 'in-sala' : ''}">${F.esc(data)}${!Store.inProgrammazione(m) && F.distanza(m.release) ? ' · ' + F.distanza(m.release) : ''}</small>
            <h3>${F.esc(m.title)}</h3>
            <p class="uscita-generi">${F.esc(dati.join(' · '))}</p>
            ${m.director ? `<p><span>Regia</span> ${F.esc(m.director)}</p>` : ''}
            ${cast ? `<p><span>Con</span> ${F.esc(cast)}</p>` : ''}
            ${m.countries?.length ? `<p class="uscita-paesi">${F.esc(m.countries.join(', '))}</p>` : ''}
          </div>
        <div class="uscita-testo">
        ${breve ? `<p>${F.esc(breve)}</p>` : ''}
        <details><summary>Dettagli</summary>
        ${motivo ? `<p>${F.esc(motivo)}</p>` : ''}
        ${seguito ? `<p>${F.esc(seguito)}</p>` : ''}
        ${interpreti.length > 2 ? `<p>Nel cast anche ${F.esc(interpreti.slice(2).join(', '))}</p>` : ''}
        <a target="_blank" rel="noopener" href="https://www.themoviedb.org/movie/${Number(m.tmdbId)}">TMDB</a>
        ${m.fonteIt ? ` · <a target="_blank" rel="noopener" href="${F.esc(m.fonteIt)}">Fonte della data italiana</a>` : ''}</details>
        </div>
        <div class="uscita-azioni">${lista === 'cinema' ? `<button class="btn btn-primary" data-aggiungi="${m.tmdbId}" data-lista="cinema">+ Al cinema</button>`
          : F.bottoneDivano(`data-aggiungi="${m.tmdbId}" data-lista="casa"`)}
        <a class="btn btn-ghost" target="_blank" rel="noopener" href="${F.esc(F.trailerUrl(m))}"><span aria-hidden="true"></span> Trailer</a>
        ${ricerca ? `<button class="btn btn-ghost" data-aggiungi="${m.tmdbId}" data-lista="visto">✓ Visto</button>` : ''}
        <button class="uscita-salta" data-salta="${m.tmdbId}">Non mi interessa</button></div></article>`;
    }).join('') || `<p>${testo[stato]}</p>`;
    if (html !== ultimoElenco) {
      elenco.innerHTML = html;
      ultimoElenco = html;
    }
    altri.hidden = disponibili.length <= limite;
  }

  let caricamento = null;
  function carica() {
    caricamento ||= scarica();
    return caricamento;
  }
  async function scarica() {
    stato = 'caricamento';
    render();
    try {
      const [risposta, testi] = await Promise.all([
        fetch('data/uscite.json', { cache: 'no-cache' }),
        fetch('data/presentazioni.json', { cache: 'no-cache' }).catch(() => null)
      ]);
      if (testi?.ok) presentazioni = await testi.json().catch(() => ({}));
      if (!risposta.ok) throw new Error();
      film = await risposta.json();
      stato = 'pronto';
    } catch { stato = 'errore'; caricamento = null; }
    render();
  }

  altri.onclick = () => { limite += 6; render(); };
  elenco.onclick = evento => {
    const btn = evento.target.closest('button');
    if (!btn) return;
    const id = Number(btn.dataset.aggiungi || btn.dataset.salta);
    const m = proposte.get(id);
    if (!m || Store.haFilm(id) || Store.scartato(id)) return;
    if (btn.dataset.aggiungi) {
      const aggiunto = Store.aggiungi(m, btn.dataset.lista);
      Avviso.mostra(`${F.esc(m.title)} aggiunto alla libreria`, 'Annulla', () => Store.disfaAggiunta(aggiunto));
    } else {
      Store.scarta(id, m);
      Avviso.mostra('Proposta nascosta', 'Annulla', () => Store.riammetti(id));
    }
  };
  return {
    catalogo: () => film,
    /* Per "Il tuo prossimo film": i titoli in sala che non hai in libreria. */
    async inSala() {
      await carica();
      return [...candidati().values()].filter(m => Store.inProgrammazione(m) && !Store.scartato(m.tmdbId));
    },
    mostra(visibile, query) {
    if (query.toLocaleLowerCase('it') !== ricerca) limite = 6;
    ricerca = query.toLocaleLowerCase('it');
    const apertura = visibile && box.hidden;
    box.hidden = !visibile;
    // Ogni apertura di Scopri rilegge il calendario.
    if (apertura) caricamento = scarica();
    else render();
  } };
})();
