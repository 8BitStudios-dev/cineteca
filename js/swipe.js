/* ══════════════════════════════════════════════════════════
   swipe.js — "L'hai visto?" sul divano

   Un mazzo di film dal 1980 in poi, dai più noti ai più di
   nicchia. Per ogni copertina: stelle in basso, poi a destra
   se l'hai visto (entra fra i visti, col voto) o a sinistra se
   non l'hai visto (sparisce dal mazzo ma resta consigliabile).
   I voti alimentano Consiglia, quindi i consigli su cinema e
   streaming migliorano a ogni film.
   ══════════════════════════════════════════════════════════ */

const Swipe = (() => {
  const FASCIA = 30;          // si mescola dentro fasce di notorietà simile
  const SOGLIA = 90;          // pixel di trascinamento per decidere

  let mazzo = null;           // promessa del file data/classici.json
  let film = [];              // tutti i film del mazzo
  let coda = [];              // quelli ancora da mostrare, in ordine
  let stelle = 0;
  let rivedi = false;          // "visto, ma lo rimetto Sul divano"
  let storia = [];            // per l'annulla: [{ f, esito, id }]
  let dialog = null;

  function carica() {
    mazzo ||= fetch('data/classici.json', { cache: 'no-cache' })
      .then(r => r.ok ? r.json() : { film: [] })
      .catch(() => ({ film: [] }))
      .then(d => { film = (d.film || []).filter(f => f.tmdbId && f.poster).sort((a, b) => a.rango - b.rango); if (!film.length) mazzo = null; return film; });
    return mazzo;
  }

  function preparaCoda() {
    const presenti = new Set(Store.all().map(m => m.tmdbId));
    const restano = film.filter(f => !presenti.has(f.tmdbId) && !Store.esitoSwipe(f.tmdbId) && !Store.scartato(f.tmdbId));
    coda = [];
    for (let i = 0; i < restano.length; i += FASCIA) {
      const fascia = restano.slice(i, i + FASCIA);
      for (let j = fascia.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        [fascia[j], fascia[k]] = [fascia[k], fascia[j]];
      }
      coda.push(...fascia);
    }
  }

  /* ── i voti della critica, uguali per card e scheda ─── */
  function critica(f) {
    const voci = [];
    if (f.rtScore != null) voci.push(`<span class="voto-critica ${f.rtScore >= 60 ? 'is-buono' : 'is-scarso'}" title="Rotten Tomatoes">🍅 ${f.rtScore}%</span>`);
    if (f.metascore != null) voci.push(`<span class="voto-critica ${f.metascore >= 61 ? 'is-buono' : f.metascore >= 40 ? '' : 'is-scarso'}" title="Metacritic">MC ${f.metascore}</span>`);
    if (f.imdbRating) voci.push(`<span class="voto-critica" title="IMDb">IMDb ${Number(f.imdbRating).toFixed(1)}</span>`);
    if (!voci.length && f.tmdbRating && f.tmdbVotes >= 50) voci.push(`<span class="voto-critica" title="TMDB">TMDB ${Number(f.tmdbRating).toFixed(1)}</span>`);
    return voci.length ? `<div class="voti-critica">${voci.join('')}</div>` : '';
  }

  const anno = f => (f.release || '').slice(0, 4);

  function carta(f, dietro = false) {
    return `<article class="sw-carta${dietro ? ' is-dietro' : ''}" data-tmdb="${f.tmdbId}">
      <img src="${F.esc(F.poster(f, 'w500'))}" alt="Locandina di ${F.esc(f.title)}" draggable="false">
      <span class="sw-timbro sw-si">VISTO</span><span class="sw-timbro sw-no">NON VISTO</span>
      <div class="sw-info">
        <h3>${F.esc(f.title)}${anno(f) ? ` <small>${anno(f)}</small>` : ''}</h3>
        <p>${F.esc([f.director, f.genres?.slice(0, 2).join(' · ')].filter(Boolean).join(' · '))}</p>
        ${critica(f)}
      </div>
    </article>`;
  }

  function disegna() {
    const pila = dialog.querySelector('.sw-pila');
    const [primo, secondo] = coda;
    pila.innerHTML = primo
      ? (secondo ? carta(secondo, true) : '') + carta(primo)
      : `<p class="sw-fine">${film.length ? 'Hai passato tutto il mazzo. Domani potrebbero esserci nuovi film.' : 'Il mazzo non è ancora pronto: si genera con l’aggiornamento quotidiano.'}</p>`;
    stelle = 0; rivedi = false;
    aggiornaStelle();
    dialog.querySelector('.sw-conta').textContent = `${Store.quantiSwipe()} valutati · ${coda.length} da scoprire`;
    dialog.querySelector('.sw-annulla').disabled = !storia.length;
    dialog.querySelectorAll('.sw-azioni button, .sw-stelle button').forEach(b => { b.disabled = !primo; });
    if (primo) trascinabile(pila.querySelector('.sw-carta:not(.is-dietro)'));
  }

  function aggiornaStelle() {
    dialog.querySelectorAll('.sw-stelle button').forEach(b => {
      const n = Number(b.dataset.stella);
      b.classList.toggle('is-piena', n <= stelle);
      b.setAttribute('aria-pressed', String(n === stelle));
    });
    const riv = dialog.querySelector('.sw-rivedi');
    if (riv) riv.innerHTML = F.bottoneDivano('data-sw-rivedi', rivedi);
    const giudizio = dialog.querySelector('.sw-giudizio');
    if (giudizio) giudizio.textContent = stelle ? F.stelleTesto(stelle) : 'Tocca le stelle per votare';
  }

  /* Il film come entra nella libreria: stessa forma del catalogo,
     senza trama e sfondo per tenere leggero il profilo sincronizzato. */
  function perLibreria(f) {
    const { rango, votiAl, plot, backdrop, ...dati } = f;
    return { ...dati, cast: (f.castDetail || []).map(c => c.name) };
  }

  function decidi(esito) {
    const f = coda.shift();
    if (!f) return;
    let id = null;
    if (esito === 'visto') {
      id = Store.aggiungi(perLibreria(f), 'visto');
      if (stelle) Store.setRating(id, stelle);
      if (rivedi && !Store.byId(id)?.user.rewatch) Store.toggleRewatch(id);
    }
    Store.segnaSwipe(f.tmdbId, esito);
    storia.push({ f, esito, id });
    if (storia.length > 20) storia.shift();
    disegna();
  }

  function annulla() {
    const ultimo = storia.pop();
    if (!ultimo) return;
    if (ultimo.id) Store.disfaAggiunta(ultimo.id);
    Store.annullaSwipe(ultimo.f.tmdbId);
    coda.unshift(ultimo.f);
    disegna();
  }

  function vola(carta, verso) {
    carta.style.transition = 'transform .28s ease-out, opacity .28s';
    carta.style.transform = `translateX(${verso * 120}vw) rotate(${verso * 24}deg)`;
    carta.style.opacity = '0';
    setTimeout(() => decidi(verso > 0 ? 'visto' : 'saltato'), 200);
  }

  function trascinabile(carta) {
    let x0 = null, y0 = 0, dx = 0, t0 = 0;
    const si = carta.querySelector('.sw-si'), no = carta.querySelector('.sw-no');
    carta.addEventListener('pointerdown', e => {
      x0 = e.clientX; y0 = e.clientY; dx = 0; t0 = Date.now();
      carta.setPointerCapture(e.pointerId);
      carta.style.transition = 'none';
    });
    carta.addEventListener('pointermove', e => {
      if (x0 === null) return;
      dx = e.clientX - x0;
      const dy = (e.clientY - y0) * 0.2;
      carta.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
      si.style.opacity = Math.max(0, Math.min(1, dx / SOGLIA));
      no.style.opacity = Math.max(0, Math.min(1, -dx / SOGLIA));
    });
    const fine = e => {
      if (x0 === null) return;
      x0 = null;
      const rapido = Math.abs(dx) > 40 && Date.now() - t0 < 250;
      if (e.type === 'pointerup' && Math.abs(dx) > Math.abs(e.clientY - y0) && (Math.abs(dx) > SOGLIA || rapido)) return vola(carta, Math.sign(dx));
      carta.style.transition = 'transform .2s';
      carta.style.transform = '';
      si.style.opacity = no.style.opacity = 0;
    };
    carta.addEventListener('pointerup', fine);
    carta.addEventListener('pointercancel', fine);
  }

  function premuto(verso) {
    const carta = dialog?.querySelector('.sw-carta:not(.is-dietro)');
    if (carta) vola(carta, verso);
  }

  async function apri() {
    dialog?.remove();
    dialog = document.createElement('dialog');
    dialog.className = 'swipe';
    dialog.setAttribute('aria-label', 'L’hai visto?');
    dialog.innerHTML = `
      <header class="sw-testa">
        <div><strong>L’hai visto?</strong><small class="sw-conta">Caricamento…</small></div>
        <button class="btn btn-ghost sw-annulla" type="button">↶ Annulla</button>
        <button class="sw-chiudi" type="button" aria-label="Chiudi"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </header>
      <div class="sw-pila"><p class="sw-fine">Caricamento del mazzo…</p></div>
      <div class="sw-stelle" role="group" aria-label="Il tuo voto">
        ${[1, 2, 3, 4, 5].map(n => `<button type="button" data-stella="${n}" aria-label="${n} ${n === 1 ? 'stella' : 'stelle'}: ${F.stelleTesto(n)}" title="${F.stelleTesto(n)}">★</button>`).join('')}
      </div>
      <p class="sw-giudizio" aria-live="polite"></p>
      <div class="sw-rivedi">${F.bottoneDivano('data-sw-rivedi')}</div>
      <div class="sw-azioni">
        <button class="btn btn-ghost" type="button" data-verso="-1">← Non visto</button>
        <button class="btn btn-primary" type="button" data-verso="1">Visto →</button>
      </div>
      <p class="sw-aiuto">Scegli le stelle e scorri a destra se l’hai visto, a sinistra se non l’hai visto.</p>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => { dialog.remove(); dialog = null; });
    dialog.addEventListener('click', e => {
      if (e.target.closest('.sw-chiudi')) return dialog.close();
      if (e.target.closest('.sw-annulla')) return annulla();
      const stella = e.target.closest('[data-stella]');
      if (stella) { const n = Number(stella.dataset.stella); stelle = stelle === n ? 0 : n; return aggiornaStelle(); }
      if (e.target.closest('[data-sw-rivedi]')) { rivedi = !rivedi; return aggiornaStelle(); }
      const verso = e.target.closest('[data-verso]');
      if (verso) premuto(Number(verso.dataset.verso));
    });
    dialog.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') premuto(1);
      else if (e.key === 'ArrowLeft') premuto(-1);
      else if (/^[1-5]$/.test(e.key)) { stelle = Number(e.key); aggiornaStelle(); }
      else if (e.key === 'Backspace') annulla();
    });
    dialog.showModal();
    storia = [];
    await carica();
    if (!dialog) return;
    preparaCoda();
    disegna();
  }

  /* ── invito in Per te ──────────────────────────────── */
  const invitoEl = document.getElementById('swipe-invito');
  invitoEl?.addEventListener('click', e => { if (e.target.closest('[data-swipe]')) apri(); });
  function invito(visibile) {
    if (!invitoEl) return;
    invitoEl.hidden = !visibile;
    if (!visibile) return;
    const n = Store.quantiSwipe();
    invitoEl.innerHTML = `<div><strong>L’hai visto?</strong>
      <span>${n ? `${n} film già valutati. Continua a scorrere per affinare i consigli.` : 'Scorri le copertine dal 1980 a oggi: a destra i film visti, con le stelle, a sinistra quelli no.'}</span></div>
      <button class="btn btn-primary" data-swipe>${n ? 'Continua' : 'Inizia'}</button>`;
  }

  /* ── recuperi per te: film del mazzo affini ai tuoi gusti ─ */
  function recuperi(quanti = 6) {
    if (!film.length) return [];
    const presenti = new Set(Store.all().map(m => m.tmdbId));
    const candidati = film.filter(f => !presenti.has(f.tmdbId) && !Store.scartato(f.tmdbId) && Store.esitoSwipe(f.tmdbId) !== 'visto');
    const voti = Consiglia.perGusto(candidati);
    if (!voti) return [];
    return voti.filter(v => v.positivi > 0).sort((a, b) => b.punti - a.punti).slice(0, quanti);
  }

  return { apri, carica, invito, recuperi, critica, perLibreria, pronto: () => film.length > 0, tutti: () => film };
})();
