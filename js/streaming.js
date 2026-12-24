/* ══════════════════════════════════════════════════════════
   streaming.js — "Nuovi in streaming" dentro Scopri

   Legge data/streaming.json (aggiornato ogni giorno da GitHub) e
   mostra i film arrivati da poco negli abbonamenti italiani.
   Prima i tuoi servizi, poi quelli più vicini ai tuoi gusti; a
   parità, i più recenti e i più popolari.
   ══════════════════════════════════════════════════════════ */

const Streaming = (() => {
  const box = document.getElementById('streaming');
  const RECENTI_GIORNI = 45;
  let dati = null;
  let stato = 'attesa';
  let filtro = '';

  async function carica() {
    stato = 'caricamento';
    try {
      const r = await fetch('data/streaming.json', { cache: 'no-cache' });
      dati = r.ok ? await r.json() : null;
      // La vecchia cache mescolava noleggi e abbonamenti sotto Apple TV.
      for (const f of dati?.film || []) f.servizi = (f.servizi || []).filter(s => s !== 'Apple TV' && s !== 'Apple TV Store');
      stato = dati?.film?.length ? 'pronto' : 'vuoto';
    } catch { stato = 'errore'; }
    render();
  }

  const arrivo = f => Object.entries(f.arrivi || {}).filter(([s]) => f.servizi.includes(s))
    .map(([, d]) => d).sort().at(-1) || '';

  function candidati() {
    const oggi = Programmazione.oggi();
    const soglia = new Date(Date.parse(oggi) - RECENTI_GIORNI * 86400000).toISOString().slice(0, 10);
    const anno = new Date(Date.parse(oggi) - 365 * 86400000).toISOString().slice(0, 10);
    // Con dati veri contano gli arrivi recenti; finché le date sono stimate
    // (primi giorni) si ripiega sui film usciti nell'ultimo anno.
    const presenti = new Set(Store.all().map(m => m.tmdbId));
    return dati.film.filter(f => f.servizi?.length && !presenti.has(f.tmdbId) && !Store.scartato(f.tmdbId)
      && (f.stimato ? (f.release || '') >= anno : arrivo(f) >= soglia));
  }

  function ordina(lista) {
    const miei = new Set(Store.profilo()?.servizi || []);
    const gusto = new Map((Consiglia.perGusto(lista) || []).map(v => [v.film.tmdbId, v]));
    const preferenze = Consiglia.preferenze();
    const punti = f => gusto.get(f.tmdbId)?.punti ?? preferenze.punti(f) * 5;
    return lista.map(f => ({ f, miei: f.servizi.filter(s => miei.has(s)), punti: punti(f), motivi: gusto.get(f.tmdbId)?.motivi || [] }))
      .sort((a, b) => Number(b.miei.length > 0) - Number(a.miei.length > 0)
        || b.punti - a.punti
        || arrivo(b.f).localeCompare(arrivo(a.f))
        || (b.f.popularity || 0) - (a.f.popularity || 0));
  }

  function card({ f, miei }) {
    const piattaforme = filtro && filtro !== 'miei' ? [filtro] : miei.length ? miei : f.servizi;
    const data = arrivo({ ...f, servizi:piattaforme });
    const quando = f.stimato || !data ? '' : 'Arrivato ' + F.dataBreve(new Date(data + 'T12:00:00'));
    const trama = String(f.plot || f.trama || '').replace(/\s+/g, ' ').trim();
    const servizi = piattaforme.slice(0, 3);
    return `<article class="st-card">
      <div class="st-poster">
        ${f.poster ? `<img loading="lazy" src="${F.esc(F.poster(f, 'w342'))}" alt="" onerror="this.remove()">` : ''}
        <span class="st-loghi">${servizi.map(s => Divano.logo(s)).join('')}</span>
      </div>
      ${quando ? `<small>${F.esc(quando)}</small>` : ''}
      <h3>${F.esc(f.title)}${f.release ? ` <span>${f.release.slice(0, 4)}</span>` : ''}</h3>
      ${Swipe.critica(f)}
      ${trama ? `<p class="st-trama">${F.esc(trama)}</p>` : F.genereTrama(f)}
      <div class="st-azioni">
        ${F.bottoneDivano(`data-st-aggiungi="${f.tmdbId}" data-lista="casa"`)}
        <button class="btn btn-ghost" data-st-aggiungi="${f.tmdbId}" data-lista="visto" aria-label="Già visto">✓</button>
        ${F.linkTrailer(f)}
        <button class="btn btn-ghost" data-st-salta="${f.tmdbId}" aria-label="Non mi interessa">✕</button>
      </div>
    </article>`;
  }

  function render() {
    if (!box || box.hidden) return;
    if (stato !== 'pronto') {
      box.innerHTML = stato === 'vuoto'
        ? '<h2>In streaming</h2><p class="nota">Nessuna novità disponibile.</p>' : `<h2>In streaming</h2><p class="nota">${stato === 'errore' ? 'Novità non disponibili.' : 'Caricamento…'}</p>`;
      return;
    }
    const voci = ordina(candidati());
    const servizi = [...new Set(voci.flatMap(v => v.f.servizi))];
    if (filtro === 'miei' ? !Store.profilo()?.servizi?.length : !servizi.includes(filtro)) filtro = '';
    const barra = box.querySelector('.st-filtri');
    const posizione = barra?.scrollLeft || 0;
    const fila = box.querySelector('.st-fila');
    const scorrimento = fila?.dataset.filtro === filtro ? fila.scrollLeft : 0;
    const attivo = barra?.contains(document.activeElement);
    const mostrate = voci.filter(v => !filtro || (filtro === 'miei' ? v.miei.length : v.f.servizi.includes(filtro))).slice(0, 24);
    const chip = (k, testo) => `<button data-st-filtro="${F.esc(k)}" aria-pressed="${filtro === k}">${testo}</button>`;
    box.innerHTML = `<h2>In streaming</h2>
      <div class="rubriche st-filtri" data-scorre>${chip('', 'Tutti')}${Store.profilo()?.servizi?.length ? chip('miei', 'I miei abbonamenti') : ''}${servizi.map(s => chip(s, Divano.logo(s, true))).join('')}</div>
      <div class="st-fila" data-scorre data-filtro="${F.esc(filtro)}">${mostrate.map(card).join('') || '<p class="nota">Nessuna novità per questo filtro.</p>'}</div>
      <p class="nota">Abbonamenti italiani, dati TMDB e JustWatch aggiornati ogni giorno.</p>`;
    const nuovaBarra = box.querySelector('.st-filtri');
    nuovaBarra.scrollLeft = posizione;
    box.querySelector('.st-fila').scrollLeft = scorrimento;
    if (attivo) nuovaBarra.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }

  box?.addEventListener('click', e => {
    const f = e.target.closest('[data-st-filtro]');
    if (f) { filtro = filtro === f.dataset.stFiltro ? '' : f.dataset.stFiltro; return render(); }
    const btn = e.target.closest('[data-st-aggiungi], [data-st-salta]');
    if (!btn || !dati) return;
    const id = Number(btn.dataset.stAggiungi || btn.dataset.stSalta);
    const film = dati.film.find(x => x.tmdbId === id);
    if (!film || Store.haFilm(id)) return;
    if (btn.dataset.stAggiungi) {
      const { arrivi, servizi, vistoIl, stimato, popularity, backdrop, ...base } = film;
      const aggiunto = Store.aggiungi({ ...base, trama: base.trama || F.tramaBreve(plot || ''), cast: (film.castDetail || []).map(c => c.name) }, btn.dataset.lista);
      Avviso.mostra(`${F.esc(film.title)} aggiunto ${btn.dataset.lista === 'visto' ? 'ai visti' : 'al divano'}`, 'Annulla', () => Store.disfaAggiunta(aggiunto));
    } else {
      Store.scarta(id, film);
      Avviso.mostra('Proposta nascosta', 'Annulla', () => Store.riammetti(id));
    }
    render();
  });

  let attesa = null;
  return {
    catalogo: () => dati?.film || [],
    /* Per "Il tuo prossimo film": le novità ancora da decidere. */
    async novita() {
      if (stato !== 'pronto') { attesa ||= carica().finally(() => { attesa = null; }); await attesa; }
      return stato === 'pronto' ? candidati() : [];
    },
    arrivo,
    mostra(visibile) {
      if (!box) return;
      const apertura = visibile && box.hidden;
      box.hidden = !visibile;
      if (apertura && stato !== 'pronto' && stato !== 'caricamento') carica();
      render();
    }
  };
})();
