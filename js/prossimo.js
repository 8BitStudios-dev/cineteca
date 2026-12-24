// Tre selezioni locali per Il tuo prossimo film.
const Prossimo = (() => {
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

  function candidati(libreria, mazzo) {
    const presenti = new Set(libreria.map(m => m.tmdbId));
    const visti = new Set();
    const lista = [];
    const aggiungi = (f, fonte, salvato = false) => {
      const chiave = `${(f?.title || '').toLowerCase()}|${(f?.release || '').slice(0, 4)}`;
      if (!f?.tmdbId || visti.has(f.tmdbId) || visti.has(chiave) || (!salvato && presenti.has(f.tmdbId)) || Store.rinviato(f.tmdbId) || Store.scartato(f.tmdbId)) return;
      visti.add(f.tmdbId); visti.add(chiave);
      lista.push({ f, fonte, salvato });
    };
    // I voti della critica dei film in sala vengono dal mazzo, se il film c'è.

    for (const f of fonti.sala) aggiungi({ ...mazzo.get(f.tmdbId), ...f }, 'sala');
    for (const f of fonti.streaming) aggiungi({ ...mazzo.get(f.tmdbId), ...f }, 'streaming');
    for (const f of libreria) if (!f.user.seen && f.lista === 'casa') aggiungi({ ...mazzo.get(f.tmdbId), ...f }, 'recupero', true);
    for (const f of mazzo.values()) if (Store.esitoSwipe(f.tmdbId) !== 'visto') aggiungi(f, 'recupero');
    return lista;
  }

  // Ogni caratteristica ha un peso limitato, anche dopo centinaia di visioni.
  function tratti(f) {
    const generi = f.genres || [];
    const atmosfere = [['Horror','Thriller'], ['Fantascienza','Fantasy'],
      ['Dramma','Romance'], ['Azione','Avventura']];
    const temi = [...new Set([...(f.temi || []), ...generi])];
    const persone = [f.director, ...(f.castDetail?.length ? f.castDetail : f.cast || [])
      .slice(0,6).map(c => c.name || c)].filter(Boolean);
    return { temi, persone, atmosfere: atmosfere.flatMap((g,i) => g.some(t => generi.includes(t)) ? [i] : []) };
  }

  function modello(libreria, mazzo) {
    const pesi = new Map(), amati = [];
    const ora = Date.now();
    function registra(f, voto, recente) {
      const t = tratti(f);
      for (const k of [...t.temi, ...t.atmosfere, ...t.persone]) {
        const p = pesi.get(k) || { somma:0, n:0 };
        p.somma += voto * recente;
        p.n += recente;
        pesi.set(k, p);
      }
      if (f.user?.myRating >= 4) amati.push({ f, t, forza:voto * recente });
    }
    for (const m of libreria) {
      if (!m.user.seen) continue;
      const eta = Math.max(0, ora - Date.parse(m.user.seenAt));
      const recente = Number.isFinite(eta) ? 0.6 + 0.4 / (1 + eta / 31536000000) : 0.7;
      registra({...mazzo.get(m.tmdbId), ...m}, F.stelleGradimento(m.user.myRating) || 0.08, recente);
    }
    const esclusi = new Set();
    for (const m of [...mazzo.values(), ...Store.catalogo(), ...Uscite.catalogo(), ...Streaming.catalogo()]) {
      if (!Store.scartato(m.tmdbId) || esclusi.has(m.tmdbId)) continue;
      esclusi.add(m.tmdbId);
      registra(m, -0.3, 0.5);
    }
    // Limita il lavoro per candidato sui telefoni con librerie grandi.
    const esempi = amati.sort((a,b) => b.forza - a.forza).slice(0,32);
    const profilo = Store.profilo();
    const peso = k => {
      const p = pesi.get(k);
      return p ? p.somma / (p.n + 1) : 0;
    };
    return x => {
      const { f, fonte } = x;
      const t = tratti(f);
      let simile = 0, esempio;
      for (const a of esempi) {
        let comuni = 0;
        for (const k of t.temi) if (a.t.temi.includes(k)) comuni++;
        const regia = f.director && f.director === a.f.director;
        const attore = t.persone.some(k => k !== f.director && a.t.persone.includes(k));
        const affinita = a.forza * Math.min(1, 1.5 * comuni /
          Math.max(1, t.temi.length + a.t.temi.length) + (regia ? 0.35 : attore ? 0.15 : 0));
        if (affinita > simile) {
          simile = affinita;
          esempio = a.f;
        }
      }
      const valore = k => peso(k) + (profilo.generi.includes(k) ? 0.35 : 0);
      const migliore = t.temi.reduce((a,b) => valore(b) > valore(a) ? b : a, '');
      const temi = [...t.temi, ...t.atmosfere];
      const gusto = Math.min(1, temi.reduce((s,k) => s + valore(k),0) / Math.max(1,temi.length));
      const persona = t.persone.reduce((a,b) => peso(b) > peso(a) ? b : a, '');
      const cast = Math.max(0,...t.persone.map(peso)) + Math.min(0,...t.persone.map(peso));
      const incluso = f.servizi?.some(s => profilo.servizi.includes(s)) || Divano.offerte(f)?.miei.length;
      const disponibile = fonte === 'sala' || incluso || f.user?.pronto;
      const qualita = F.mediaVoti(f);
      const punti = 35 * simile + 20 * gusto + 15 * cast + (disponibile ? 10 : 0) + (qualita ?? 50) / 10;
      const motivo = gusto < 0 && !esempio && !persona && !x.salvato ? "" : esempio && simile >= 0.2 ? 'Come «' + esempio.title + '» · ' + '★'.repeat(esempio.user.myRating)
        : persona ? 'Hai apprezzato ' + persona
        : migliore ? migliore + ' tra i tuoi gusti'
        : incluso ? 'Incluso nei tuoi abbonamenti'
        : x.salvato ? 'Scelto da te' : qualita ? 'Media voti ' + Math.round(qualita) + '/100' : '';
      return { ...x, punti, motivo, temi:t.temi };
    };
  }

  const sezioni = { recupero:'📺 Da recuperare', streaming:'🍿 Novità Streaming', sala:'🎬 Ora al cinema' };
  const limiti = { recupero:6, streaming:4, sala:2 };
  function classifica() {
    const libreria = Store.all();
    if (libreria.filter(m => m.user.seen).length < 3) return [];
    const mazzo = new Map(Swipe.tutti().map(f => [f.tmdbId, f]));
    const valuta = modello(libreria, mazzo);
    const tutti = candidati(libreria, mazzo);
    const scelti = [];
    for (const fonte of Object.keys(sezioni)) {
      const gruppo = tutti.filter(x => x.fonte === fonte);
      const lista = gruppo.map(valuta).filter(x => x.motivo && x.punti > 0);
      const usati = new Set();
      for (let i = 0; i < limiti[fonte] && lista.length; i++) {
        const valore = x => x.punti + 10 * x.temi.filter(k => !usati.has(k)).length / Math.max(1,x.temi.length);
        let primo, massimo = -Infinity;
        for (const x of lista) {
          const totale = valore(x);
          if (totale > massimo) { primo = x; massimo = totale; }
        }
        scelti.push(primo);
        primo.temi.forEach(k => usati.add(k));
        lista.splice(lista.indexOf(primo),1);
      }
    }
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
      <small>${F.esc(x.salvato ? 'Sul divano' : etichetta(x))}</small>
      <h3>${F.esc(f.title)}${anno ? ` <span>${anno}</span>` : ''}</h3>
      ${x.motivo ? `<p class="px-perche">${F.esc(x.motivo)}</p>` : ''}
      ${Swipe.critica(f)}
      ${F.genereTrama(f)}
      <div class="st-azioni">
        ${x.salvato ? `<button class="btn btn-primary" data-open="${F.esc(f.id)}">Apri scheda</button>`
          : `<button class="btn btn-primary" data-px-aggiungi="${f.tmdbId}" data-lista="${lista}">${lista === 'cinema' ? '+ Al cinema' : '+ Sul divano'}</button>`}
        <button class="btn btn-ghost" data-px-visto aria-expanded="false">Già visto</button>
        ${F.linkTrailer(f, 'Trailer')}
        <button class="btn btn-ghost" data-px-salta="${f.tmdbId}">Non mi interessa</button>
        <div class="px-stelle" role="group" aria-label="Voto da 1 a 5 stelle" hidden>
          ${[1,2,3,4,5].map(n => `<button data-px-aggiungi="${f.tmdbId}" data-lista="visto" data-px-voto="${n}" aria-label="${n} ${n === 1 ? 'stella' : 'stelle'}">★</button>`).join('')}
        </div>
      </div>
    </article>`;
  }

  let ultime = [];
  function sezione(ridisegna) {
    if (!fonti) { carica(ridisegna); return '<section class="prossimo"><h2>Il tuo prossimo film</h2><p class="nota">Sto confrontando sale, streaming e recuperi con i tuoi voti…</p></section>'; }
    ultime = classifica();

    return `<section class="prossimo"><h2>Il tuo prossimo film</h2>
      ${Object.entries(sezioni).map(([fonte, titolo]) => {
        const gruppo = ultime.filter(x => x.fonte === fonte);
        return `<section class="px-gruppo" aria-labelledby="px-${fonte}">
          <h3 id="px-${fonte}">${titolo}</h3>
          ${gruppo.length ? `<div class="st-fila" data-scorre>${gruppo.map(card).join('')}</div>`
            : '<p class="nota">Nessun nuovo consiglio al momento.</p>'}</section>`;
      }).join('')}</section>`;
  }

  // I dati cambiano durante la giornata: alla prossima apertura di Per te si ricaricano.
  const dimentica = () => { fonti = null; };
  Store.subscribe(dimentica);
  document.addEventListener('visibilitychange', () => { if (document.hidden) dimentica(); });

  document.getElementById('perte')?.addEventListener('click', e => {
    const visto = e.target.closest('[data-px-visto]');
    if (visto) {
      const stelle = visto.parentElement.querySelector('.px-stelle');
      const apri = stelle.hidden;
      for (const altro of document.querySelectorAll('[data-px-visto][aria-expanded=true]')) {
        altro.setAttribute('aria-expanded', 'false');
        altro.parentElement.querySelector('.px-stelle').hidden = true;
      }
      stelle.hidden = !apri;
      visto.setAttribute('aria-expanded', String(apri));
      if (apri) stelle.scrollIntoView({block:'nearest'});
      return;
    }
    const btn = e.target.closest('[data-px-aggiungi], [data-px-salta]');
    if (!btn) return;
    const id = Number(btn.dataset.pxAggiungi || btn.dataset.pxSalta);
    const x = ultime.find(v => v.f.tmdbId === id);
    if (!x || (!x.salvato && Store.haFilm(id))) return;
    if (btn.dataset.pxAggiungi) {
      const { arrivi, servizi, vistoIl, stimato, popularity, rango, votiAl, plot, backdrop, ...base } = x.f;
      const aggiunto = Store.aggiungi({ ...base, trama: base.trama || F.tramaBreve(plot || ''), cast: (x.f.castDetail || []).map(c => c.name || c) }, btn.dataset.lista, Number(btn.dataset.pxVoto));
      Avviso.mostra(`${F.esc(x.f.title)} ${btn.dataset.pxVoto ? '· ' + btn.dataset.pxVoto + '/5' : 'aggiunto'}`, 'Annulla', () => Store.disfaAggiunta(aggiunto));
    } else {
      Store.rinviaConsiglio(id);
      Avviso.mostra('Nascosto dai consigli per 90 giorni', 'Annulla', () => Store.rinviaConsiglio(id, false));
    }
  });

  return { sezione };
})();
