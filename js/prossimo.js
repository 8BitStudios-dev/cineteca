/* ══════════════════════════════════════════════════════════
   prossimo.js — "Il tuo prossimo film"

   Una sola classifica per tre provenienze: i film in sala oggi
   nelle tue sale, le novità negli abbonamenti e i recuperi dal
   mazzo dello swipe. Tutti passano dallo stesso profilo di gusto
   (Consiglia.perGusto), così un film in sala e uno su Netflix si
   confrontano sugli stessi criteri. Al massimo nove per
   provenienza e venti in tutto,
   perché la scelta resti varia.
   ══════════════════════════════════════════════════════════ */

const Prossimo = (() => {
  const QUANTI = 20, PER_FONTE = 9;
  let fonti = null;           // { sala, streaming, recuperi } dopo il caricamento
  let inCorso = null;

  function carica(dopo) {
    inCorso ||= Promise.all([
      Uscite.inSala().catch(() => []),
      Streaming.novita().catch(() => []),
      Swipe.carica().catch(() => [])
    ]).then(([sala, streaming]) => {
      fonti = { sala, streaming };
      inCorso = null;
      dopo?.();
    });
  }

  function candidati() {
    const visti = new Set();
    const lista = [];
    const aggiungi = (f, fonte) => {
      const chiave = `${(f?.title || '').toLowerCase()}|${(f?.release || '').slice(0, 4)}`;
      if (!f?.tmdbId || visti.has(f.tmdbId) || visti.has(chiave) || Store.haFilm(f.tmdbId) || Store.scartato(f.tmdbId)) return;
      visti.add(f.tmdbId); visti.add(chiave);
      lista.push({ f, fonte });
    };
    // I voti della critica dei film in sala vengono dal mazzo, se il film c'è.
    const mazzo = new Map(Swipe.tutti().map(f => [f.tmdbId, f]));
    for (const f of fonti.sala) aggiungi({ ...mazzo.get(f.tmdbId), ...f }, 'sala');
    for (const f of fonti.streaming) aggiungi(f, 'streaming');
    for (const f of mazzo.values()) if (Store.esitoSwipe(f.tmdbId) !== 'visto') aggiungi(f, 'recupero');
    return lista;
  }

  function classifica() {
    const lista = candidati();
    const voti = Consiglia.perGusto(lista.map(x => x.f));
    if (!voti) return [];
    const miei = new Set(Store.profilo()?.servizi || []);
    const scelti = [], conta = {};
    lista.map((x, i) => {
      let punti = voti[i].punti;
      // Un film in sala ha i giorni contati; uno nei tuoi abbonamenti si guarda stasera.
      if (x.fonte === 'sala') punti += 6;
      // Un recupero deve valere la serata: chi ha voti bassi scende, chi li ha alti sale.
      if (x.fonte === 'recupero') punti += ((F.mediaVoti(x.f) ?? 60) - 65) / 3;
      if (x.fonte === 'streaming' && x.f.servizi.some(s => miei.has(s))) punti += 6;
      return { ...x, punti, positivi: voti[i].positivi, motivi: voti[i].motivi };
    }).filter(x => x.positivi > 0)
      .sort((a, b) => b.punti - a.punti)
      .forEach(x => {
        if (scelti.length >= QUANTI || (conta[x.fonte] || 0) >= PER_FONTE) return;
        conta[x.fonte] = (conta[x.fonte] || 0) + 1;
        scelti.push(x);
      });
    return scelti;
  }

  function etichetta({ f, fonte }) {
    if (fonte === 'sala') return Store.statoSale(f) === 'in-verifica' ? 'Al cinema · orari in attesa' : 'Al cinema oggi';
    if (fonte === 'streaming') {
      const miei = (Store.profilo()?.servizi || []).filter(s => f.servizi.includes(s));
      return 'Su ' + (miei.length ? miei : f.servizi).slice(0, 2).join(', ');
    }
    return 'Da recuperare';
  }

  function card(x) {
    const { f, fonte } = x;
    const lista = fonte === 'sala' ? 'cinema' : 'casa';
    const anno = (f.release || '').slice(0, 4);
    return `<article class="st-card">
      <div class="st-poster">
        ${f.poster ? `<img loading="lazy" src="${F.esc(F.poster(f, 'w342'))}" alt="" onerror="this.remove()">` : ''}
        ${fonte === 'streaming' ? `<span class="st-loghi">${f.servizi.slice(0, 2).map(s => Divano.logo(s)).join('')}</span>` : ''}
      </div>
      <small>${F.esc(etichetta(x))}</small>
      <h3>${F.esc(f.title)}${anno ? ` <span>${anno}</span>` : ''}</h3>
      ${Swipe.critica(f)}
      ${F.genereTrama(f)}
      <div class="st-azioni">
        ${lista === 'cinema' ? `<button class="btn btn-primary" data-px-aggiungi="${f.tmdbId}" data-lista="cinema">+ Al cinema</button>`
          : F.bottoneDivano(`data-px-aggiungi="${f.tmdbId}" data-lista="casa"`)}
        <button class="btn btn-ghost" data-px-aggiungi="${f.tmdbId}" data-lista="visto" aria-label="Già visto">✓</button>
        ${F.linkTrailer(f)}
        <button class="btn btn-ghost" data-px-salta="${f.tmdbId}" aria-label="Non mi interessa">✕</button>
      </div>
    </article>`;
  }

  /* Un film che hai già Sul divano: niente da aggiungere, si apre la scheda. */
  function cardLibreria(m) {
    const anno = (m.release || '').slice(0, 4);
    return `<article class="st-card">
      <div class="st-poster">
        ${m.poster ? `<img loading="lazy" src="${F.esc(F.poster(m, 'w342'))}" alt="" onerror="this.remove()">` : ''}
      </div>
      <small>Sul divano</small>
      <h3>${F.esc(m.title)}${anno ? ` <span>${anno}</span>` : ''}</h3>
      ${Swipe.critica(m)}
      ${F.genereTrama(m)}
      <div class="st-azioni">
        <button class="btn btn-primary" data-open="${F.esc(m.id)}">Apri la scheda</button>
        ${F.linkTrailer(m)}
      </div>
    </article>`;
  }

  /* Una sola sezione per decidere cosa guardare: i film che hai già
     Sul divano (scelti fra i più vicini ai tuoi gusti) e le novità
     fuori dalla libreria (sale, abbonamenti, recuperi). */
  let ultime = [], filtro = '', ridisegnaSezione = null, tutte = false;
  const PRIME = 8;   // le altre dietro «Mostra altri», per non fare una lista infinita
  function sezione(ridisegna, libreria = []) {
    ridisegnaSezione = ridisegna;
    if (!fonti) { carica(ridisegna); return '<section class="prossimo"><h2>Il tuo prossimo film</h2><p class="nota">Sto confrontando sale, streaming e recuperi con i tuoi voti…</p></section>'; }
    ultime = classifica();
    if (!ultime.length && !libreria.length) return '';
    const schede = filtro === 'libreria' ? libreria.map(cardLibreria)
      : filtro === 'novita' ? ultime.map(card)
      : [...libreria.slice(0, 3).map(cardLibreria), ...ultime.map(card)];
    const chip = (k, testo) => `<button data-px-filtro="${k}" aria-pressed="${filtro === k}">${testo}</button>`;
    return `<section class="prossimo"><h2>Il tuo prossimo film</h2>
      ${libreria.length && ultime.length ? `<div class="rubriche px-filtri">${chip('', 'Tutti')}${chip('libreria', 'Già sul divano')}${chip('novita', 'Novità')}</div>` : ''}
      <div class="st-fila" data-scorre>${(tutte ? schede : schede.slice(0, PRIME)).join('') || '<p class="nota">Niente da proporre qui, per ora.</p>'}</div>
      ${!tutte && schede.length > PRIME ? `<button class="btn btn-ghost px-altri" data-px-altri>Mostra altri ${schede.length - PRIME}</button>` : ''}</section>`;
  }

  // I dati cambiano durante la giornata: alla prossima apertura di Per te si ricaricano.
  const dimentica = () => { fonti = null; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) dimentica(); });

  document.getElementById('perte')?.addEventListener('click', e => {
    const f = e.target.closest('[data-px-filtro]');
    if (f) { filtro = f.dataset.pxFiltro; tutte = false; ridisegnaSezione?.(); return; }
    if (e.target.closest('[data-px-altri]')) { tutte = true; ridisegnaSezione?.(); return; }
    const btn = e.target.closest('[data-px-aggiungi], [data-px-salta]');
    if (!btn) return;
    const id = Number(btn.dataset.pxAggiungi || btn.dataset.pxSalta);
    const x = ultime.find(v => v.f.tmdbId === id);
    if (!x || Store.haFilm(id)) return;
    if (btn.dataset.pxAggiungi) {
      const { arrivi, servizi, vistoIl, stimato, popularity, rango, votiAl, plot, backdrop, ...base } = x.f;
      const aggiunto = Store.aggiungi({ ...base, cast: (x.f.castDetail || []).map(c => c.name || c) }, btn.dataset.lista);
      Avviso.mostra(`${F.esc(x.f.title)} aggiunto`, 'Annulla', () => Store.disfaAggiunta(aggiunto));
    } else {
      Store.scarta(id, x.f);
      Avviso.mostra('Proposta nascosta', 'Annulla', () => Store.riammetti(id));
    }
  });

  return { sezione };
})();
