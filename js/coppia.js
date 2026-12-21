/* ══════════════════════════════════════════════════════════
   coppia.js — "Serata con Pia"

   Un questionario amichevole per scegliere un film da vedere in
   due sul divano. I gusti dell'altra persona stanno nel profilo
   personale (sincronizzato, mai nel codice pubblico) e pesano la
   classifica senza escludere niente: un "di solito lo evita" toglie
   punti, un "lo ama" ne aggiunge.

   Candidati: i film della tua lista Sul divano, il mazzo dello
   swipe non ancora visto, le novità degli abbonamenti, i film in
   sala e quelli che hai già visto e voluto rivedere (4 o 5 stelle).
   ══════════════════════════════════════════════════════════ */

const Coppia = (() => {
  const invitoEl = document.getElementById('coppia-invito');

  /* ── temi: dalle parole chiave di TMDB o dalla trama ───── */
  const TEMI_TRAMA = {
    giudiziario: /\b(process[oi]|tribunal[ei]|avvocat|giudic[ei]|giuria|aula di|condann|imputat|accusat[oa] di|innocenz)/i,
    carcere: /\b(carcer|prigion|detenut|galera|penitenziari|braccio della morte|evas[oi]on)/i,
    insegnamento: /\b(insegnant|professor|maestr[ao]\b|insegna\b|insegnare|lezioni|alfabetizz|scuola serale)/i,
    'storia vera': /\b(storia vera|vera storia|fatti reali|eventi reali|basato su (una )?storia|ispirat[oa] a (una )?(storia|fatti)|biografi)/i,
    storico: /\b(secolo|guerra mondiale|ottocento|novecento|nel 1[0-9]{3}\b|negli anni (venti|trenta|quaranta|cinquanta|sessanta)|medioev|rinascim|impero|regno d)/i,
    morale: /\b(dilemma|coscienza|colpa|giustizia|corruzion|verità|scelta morale|redenzion)/i,
    psicologico: /\b(psicolog|psichiatr|ossession|manipola|mente|paranoia|identità)/i,
    supereroi: /\b(supereroe|supereroi|superpoter|avengers|marvel)/i,
    violento: /\b(massacr|brutal|sanguinos|tortur|serial killer|vendetta spietata)/i,
    musical: /\b(musical|a passo di danza tra canzoni)\b/i,
    demenziale: /\b(demenzial|parodia|spoof|goliardic)/i,
    famiglia: /\b(famiglia|famigliar|padre e (il )?figli|madre e (la )?figli|fratell|sorell)/i,
    sociale: /\b(povertà|razzis|discrimina|immigrat|ingiustizia|emarginat|periferi|sfruttament)/i,
    giornalismo: /\b(giornalist|inchiesta|reporter|redazione)/i,
    politica: /\b(politic|elezion|governo|president[ea]|senator|complotto|potere)/i,
    spionaggio: /\b(spia|spie\b|spionaggio|agente segreto|controspionaggio|kgb)/i,
    catastrofico: /\b(catastrof|terremoto|tsunami|apocalis|cataclism)/i,
    teen: /\b(liceo|adolescent|liceal|ballo di fine anno|campus)/i,
    sdolcinato: /\b(commedia romantica|vigilia di natale|magia del natale|anima gemella)/i
  };
  /* Quello che non piace a nessuno dei due: pesa più di ogni altra cosa,
     senza sparire del tutto dai risultati. */
  const NO_DI_COPPIA = { demenziale: 9, musical: 9 };
  function temi(f) {
    const insieme = new Set(f.temi || []);
    const testo = `${f.plot || ''} ${f.trama || ''}`;
    for (const [tema, re] of Object.entries(TEMI_TRAMA)) if (re.test(testo)) insieme.add(tema);
    if ((f.genres || []).includes('Storia')) insieme.add('storico');
    return insieme;
  }

  /* ── i gusti dell'altra persona ───────────────────────── */
  const AMA = [
    ['storico', 'Film storici'], ['giudiziario', 'Processi e tribunali'], ['carcere', 'Storie di carcere'],
    ['insegnamento', 'Insegnamento e maestri'], ['morale', 'Thriller morali'], ['psicologico', 'Thriller psicologici'],
    ['storia vera', 'Storie vere'], ['Romance', 'Storie d’amore'], ['Musica', 'Musica'], ['Documentario', 'Documentari'],
    ['Animazione', 'Animazione'], ['Mistero', 'Gialli e misteri'],
    ['famiglia', 'Drammi familiari'], ['sociale', 'Film di denuncia sociale'], ['giornalismo', 'Inchieste e giornalismo'],
    ['politica', 'Politica e potere'], ['spionaggio', 'Spionaggio'], ['Italia', 'Cinema italiano']
  ];
  const EVITA = [
    ['Commedia', 'Commedie troppo comiche'], ['violento', 'Film troppo violenti'], ['supereroi', 'Supereroi e cinecomic'],
    ['Fantasy', 'Fantasy'], ['Azione', 'Azione pura'], ['Horror', 'Horror'], ['Fantascienza', 'Fantascienza'], ['Guerra', 'Guerra'],
    ['musical', 'Musical'], ['demenziale', 'Commedie demenziali'], ['Animazione', 'Cartoni animati'],
    ['Western', 'Western'], ['catastrofico', 'Film catastrofici'], ['teen', 'Film per adolescenti'],
    ['sdolcinato', 'Storie troppo sdolcinate'], ['Documentario', 'Documentari']
  ];
  /* La sezione è per le serate con Pia: i suoi gusti partono già
     impostati. Se li modifichi da "Gusti di Pia", vale il profilo. */
  const PIA = {
    nome: 'Pia',
    ama: ['storico', 'giudiziario', 'carcere', 'insegnamento', 'morale', 'psicologico', 'storia vera', 'Mistero'],
    evita: ['Commedia', 'violento', 'supereroi', 'Fantasy', 'Azione', 'musical', 'demenziale']
  };
  const coppia = () => Store.profilo()?.coppia || PIA;
  const nome = () => coppia().nome || 'Pia';

  /* ── i voti di Pia ────────────────────────────────────────
     Ogni film che vedete insieme può avere anche le sue stelle.
     Con i voti il questionario impara i suoi gusti reali: generi e
     temi dei film che ha amato salgono, quelli bocciati scendono, e
     contano sempre di più man mano che i voti crescono. */
  const votiPia = () => Store.profilo()?.votiCoppia || {};
  const votoPia = tmdbId => votiPia()[tmdbId]?.stelle || 0;
  function votaPia(f, stelle) {
    const voti = { ...votiPia() };
    if (stelle) voti[f.tmdbId] = { stelle, titolo: f.title, genres: (f.genres || []).slice(0, 4),
      temi: [...temi(f)], quando: new Date().toISOString().slice(0, 10) };
    else delete voti[f.tmdbId];
    Store.salvaProfilo({ ...Store.profilo(), votiCoppia: voti });
  }
  function appreso() {
    const somma = new Map(), conta = new Map();
    for (const v of Object.values(votiPia())) {
      const g = F.stelleGradimento(v.stelle) || 0;
      for (const k of new Set([...(v.genres || []), ...(v.temi || [])])) {
        somma.set(k, (somma.get(k) || 0) + g);
        conta.set(k, (conta.get(k) || 0) + 1);
      }
    }
    // Media per genere o tema, frenata finché i voti sono pochi.
    const pesi = new Map();
    for (const [k, s] of somma) { const n = conta.get(k); pesi.set(k, (s / n) * (n / (n + 2))); }
    return pesi;
  }

  /* ── le domande ───────────────────────────────────────── */
  const DOMANDE = [
    { id: 'serata', testo: 'Che serata è?', risposte: [
      ['leggera', 'Tranquilla e leggera'], ['pensare', 'Voglia di pensare'],
      ['emozione', 'Voglia di emozionarci'], ['tensione', 'Tensione, ma senza sangue']] },
    { id: 'tempo', testo: 'Quanto tempo avete?', risposte: [
      ['corto', 'Meno di 1h45'], ['medio', 'Fino a 2h15'], ['libero', 'Non importa']] },
    { id: 'umore', testo: 'Come vi sentite adesso?', risposte: [
      ['stanchi', 'Stanchi, poca voglia di concentrarci'], ['carichi', 'Carichi e curiosi'],
      ['giu', 'Un po’ giù, serve qualcosa che scaldi'], ['nervosi', 'Nervosi, abbiamo bisogno di staccare']] },
    { id: 'fine', testo: 'Come volete sentirvi a fine film?', risposte: [
      ['sereni', 'Sereni e sollevati'], ['discutere', 'Con qualcosa di cui discutere'],
      ['commossi', 'Commossi'], ['fiato', 'Ancora col fiato sospeso']] },
    { id: 'peso', testo: 'Quanto peso emotivo reggete stasera?', risposte: [
      ['poco', 'Poco'], ['medio', 'Un po’'], ['tanto', 'Anche un pugno nello stomaco']] },
    { id: 'rischio', testo: 'Quanto volete rischiare?', risposte: [
      ['sicuro', 'Andiamo sul sicuro'], ['tanti', 'Un film che piace a tanti'],
      ['scoperta', 'Una piccola scoperta'], ['scommessa', 'Una scommessa']] },
    { id: 'ritmo', testo: 'Che ritmo preferite?', risposte: [
      ['lento', 'Lento, da gustare'], ['dialoghi', 'Dialoghi serrati e personaggi forti'],
      ['colpi', 'Colpi di scena uno dopo l’altro']] },
    { id: 'chi', testo: 'Chi sceglie stasera?', singola: true, risposte: () => [
      ['lei', `Più ${nome()}`], ['pari', 'Metà e metà'], ['io', 'Più io']] }
  ];

  /* Quanto ogni risposta sposta i generi (nomi TMDB in italiano) e i temi. */
  const SPINTE = {
    serata: {
      leggera: { Commedia: 2, Romance: 2, Animazione: 2, Famiglia: 1.5, Musica: 1, Horror: -3, Guerra: -2, violento: -2 },
      pensare: { Dramma: 2, Storia: 1.5, Documentario: 1.5, giudiziario: 2, morale: 2, psicologico: 1.5 },
      emozione: { Dramma: 2, Romance: 2, Musica: 1.5, 'storia vera': 2 },
      tensione: { Thriller: 2.5, Mistero: 2.5, Crime: 2, psicologico: 1.5, Horror: -2, violento: -3 }
    },
    umore: {
      stanchi: { Commedia: 1.5, Animazione: 1.5, Romance: 1, Fantascienza: -1, psicologico: -1 },
      carichi: { Thriller: 1.5, Mistero: 1.5, Fantascienza: 1, psicologico: 1.5, morale: 1 },
      giu: { Commedia: 2, Romance: 1.5, Famiglia: 1.5, Musica: 1.5, Animazione: 1, Guerra: -2.5, Horror: -3, violento: -2 },
      nervosi: { Commedia: 2, Avventura: 1.5, Animazione: 1.5, Horror: -2.5, Thriller: -1, violento: -2 }
    },
    fine: {
      sereni: { Commedia: 1.5, Romance: 1.5, Famiglia: 1.5, Musica: 1.5, Guerra: -2.5, Horror: -3, violento: -2.5 },
      discutere: { Dramma: 1.5, Mistero: 1, morale: 2.5, giudiziario: 2, psicologico: 1.5, storico: 1 },
      commossi: { Dramma: 2.5, Romance: 1.5, 'storia vera': 2, Musica: 1 },
      fiato: { Thriller: 2.5, Mistero: 2, Crime: 1.5, Azione: 0.5 }
    },
    peso: {
      poco: { Guerra: -3, Horror: -3, violento: -3, carcere: -1, Commedia: 1, Animazione: 1 },
      medio: {},
      tanto: { Dramma: 2, Guerra: 1.5, 'storia vera': 1.5, carcere: 1, storico: 1 }
    },
    ritmo: {
      lento: { Dramma: 1.5, Storia: 1, Romance: 1, Azione: -2 },
      dialoghi: { Dramma: 1.5, Crime: 1, giudiziario: 2.5, Mistero: 1, morale: 1 },
      colpi: { Thriller: 2, Mistero: 2, Crime: 1, Azione: 1, Avventura: 0.5 }
    }
  };

  /* ── candidati ────────────────────────────────────────── */
  let fonti = null;
  async function carica() {
    const [sala, streaming] = await Promise.all([
      Uscite.inSala().catch(() => []), Streaming.novita().catch(() => []), Swipe.carica().catch(() => [])
    ]);
    fonti = { sala, streaming };
  }

  function candidati() {
    const visti = new Set(), lista = [];
    const metti = (f, fonte) => {
      const chiave = `${(f?.title || '').toLowerCase()}|${(f?.release || '').slice(0, 4)}`;
      if (!f?.tmdbId || visti.has(f.tmdbId) || visti.has(chiave) || Store.scartato(f.tmdbId)) return;
      visti.add(f.tmdbId); visti.add(chiave);
      lista.push({ f, fonte });
    };
    const mazzo = new Map(Swipe.tutti().map(f => [f.tmdbId, f]));
    const libreria = Store.all();
    const presenti = new Set(libreria.map(m => m.tmdbId));
    for (const m of libreria) {
      if (m.lista === 'casa' && !m.user.seen) metti({ ...mazzo.get(m.tmdbId), ...m }, 'lista');
      else if (m.user.seen && m.user.myRating >= 4) metti({ ...mazzo.get(m.tmdbId), ...m }, 'rivedere');
    }
    for (const f of fonti.streaming) if (!presenti.has(f.tmdbId)) metti({ ...mazzo.get(f.tmdbId), ...f }, 'streaming');
    for (const f of fonti.sala) if (!presenti.has(f.tmdbId)) metti({ ...mazzo.get(f.tmdbId), ...f }, 'sala');
    for (const f of mazzo.values()) if (!presenti.has(f.tmdbId) && Store.esitoSwipe(f.tmdbId) !== 'visto') metti(f, 'mazzo');
    return lista;
  }

  /* ── punteggio ────────────────────────────────────────── */
  function spinta(tabella, generi, temiFilm) {
    let s = 0;
    for (const [chi, peso] of Object.entries(tabella || {})) if (generi.has(chi) || temiFilm.has(chi)) s += peso;
    return s;
  }

  /* Le risposte sono elenchi: si possono scegliere più opzioni.
     Le spinte di più scelte si fanno la media, così due risposte non
     pesano il doppio di una. Elenco vuoto = "Va bene tutto". */
  const scelte = (risposte, id) => [].concat(risposte[id] || []).filter(v => v !== 'tutto');
  const media = valori => valori.length ? valori.reduce((s, v) => s + v, 0) / valori.length : 0;

  function classifica(risposte) {
    const lista = candidati();
    const gusto = Consiglia.perGusto(lista.map(x => x.f)) || lista.map(() => ({ punti: 0, positivi: 0 }));
    const scala = Math.max(1, ...gusto.map(g => Math.abs(g.punti)));
    // "Va bene tutto" non sposta niente: nessuna spinta, nessun limite, e su chi sceglie vale metà e metà.
    const pesi = { lei: [0.5, 1.6], pari: [1, 1], io: [1.6, 0.5] }[scelte(risposte, 'chi')[0]] || [1, 1];
    const tempi = scelte(risposte, 'tempo');
    const limite = tempi.includes('libero') || !tempi.length ? null : Math.max(...tempi.map(v => ({ corto: 105, medio: 135 }[v] || 999)));
    const rischi = scelte(risposte, 'rischio');
    const lei = coppia() || { ama: [], evita: [] };
    const ama = new Set(lei.ama || []), evita = new Set(lei.evita || []);
    const imparato = appreso();
    const giaVotati = votiPia();
    const miei = new Set(Store.profilo()?.servizi || []);

    return lista.map((x, i) => {
      const f = x.f;
      const generi = new Set([...(f.genres || []), ...(f.countries || [])]);
      const temiFilm = temi(f);
      const mediaVoti = F.mediaVoti(f);
      const voti = f.tmdbVotes || 0;
      // Gusto tuo, da -10 a +10.
      const tuo = gusto[i].punti / scala * 10;
      // Gusto suo: ciò che ama aggiunge, ciò che evita toglie, ma non esclude.
      const piace = [...ama].filter(t => generi.has(t) || temiFilm.has(t));
      const nonPiace = [...evita].filter(t => generi.has(t) || temiFilm.has(t));
      // Un dramma con un sorriso non è una "commedia troppo comica".
      const soloCommedia = nonPiace.includes('Commedia') && generi.has('Dramma') ? 0.4 : 1;
      const suo = Math.min(10, piace.length * 3.5) - nonPiace.reduce((s, t) => s + (t === 'Commedia' ? 4 * soloCommedia : 4), 0);

      // Quello che i voti di Pia hanno insegnato, fino a ±6 punti.
      let dalleStelle = 0;
      for (const k of new Set([...generi, ...temiFilm])) dalleStelle += imparato.get(k) || 0;
      const suoTotale = suo + Math.max(-6, Math.min(6, dalleStelle * 3));
      let punti = tuo * pesi[0] + suoTotale * pesi[1];
      // Un film che Pia ha già votato l'avete visto insieme: meglio altro.
      if (giaVotati[f.tmdbId]) punti -= 5;
      for (const [tema, peso] of Object.entries(NO_DI_COPPIA)) if (temiFilm.has(tema)) punti -= peso;
      for (const domanda of ['serata', 'umore', 'fine', 'peso', 'ritmo'])
        punti += media(scelte(risposte, domanda).map(v => spinta(SPINTE[domanda][v], generi, temiFilm)));

      // Il tempo: oltre il limite più largo scelto si perde molto, senza durata nota poco.
      if (limite && f.runtime) punti -= Math.max(0, f.runtime - limite) / 6;
      if (scelte(risposte, 'umore').includes('stanchi') && f.runtime > 130) punti -= 2;

      // Il rischio.
      let scommessa = false;
      const effetti = rischi.map(r => {
        if (r === 'sicuro') return mediaVoti ? (mediaVoti - 65) / 4 : -3;
        if (r === 'tanti') return Math.min(6, Math.log10(voti + 1) * 1.6) - 3;
        if (r === 'scoperta') return (voti && voti < 4000 ? 3 : -2) + (mediaVoti ? (mediaVoti - 65) / 6 : 0);
        // Una scommessa: lontano dalle tue abitudini, ma con almeno un aggancio.
        scommessa = tuo < 2 && (piace.length > 0 || (mediaVoti || 0) >= 72);
        return -tuo * pesi[0] * 0.7 + (scommessa ? 5 : 0);
      });
      punti += media(effetti);

      // Dove si vede stasera.
      if (x.fonte === 'streaming' && (f.servizi || []).some(s => miei.has(s))) punti += 2;
      if (x.fonte === 'lista') punti += 1.5;
      if (x.fonte === 'rivedere') punti -= 1;
      if (x.fonte === 'sala') punti -= 1;      // la sala è un'altra serata
      // Un pizzico di caso, così "Un'altra proposta" cambia davvero.
      punti += Math.random() * 1.2;
      return { ...x, punti, piace, scommessa };
    }).sort((a, b) => b.punti - a.punti);
  }

  /* ── interfaccia ──────────────────────────────────────── */
  let dialog = null, passo = 0, risposte = {}, proposte = [], mostrate = 0, votando = null, faseVoto = 'mio', mieStelle = 0;
  const QUANTE = 5;

  function invito(visibile) {
    if (!invitoEl) return;
    invitoEl.hidden = !visibile;
    if (!visibile) return;
    const c = coppia();
    invitoEl.innerHTML = `<div><strong>Serata con ${F.esc(c.nome)}</strong>
      <span>Otto domande e qualche proposta che piaccia a te e a ${F.esc(c.nome)}.</span></div>
      <button class="btn btn-primary" data-coppia>Iniziamo</button>`;
  }

  function apri() {
    dialog?.remove();
    dialog = document.createElement('dialog');
    dialog.className = 'coppia';
    dialog.setAttribute('aria-label', `Serata con ${nome()}`);
    document.body.append(dialog);
    dialog.addEventListener('click', clic);
    dialog.addEventListener('close', () => dialog?.remove());
    dialog.showModal();
    passo = 0; risposte = {};
    disegna();
  }

  function testa(titolo, sotto = '') {
    return `<header class="cp-testa"><div><strong>${F.esc(titolo)}</strong>${sotto ? `<span>${F.esc(sotto)}</span>` : ''}</div>
      <button class="btn btn-ghost" data-cp-chiudi aria-label="Chiudi">✕</button></header>`;
  }

  function disegnaGusti() {
    const c = coppia() || { nome: '', ama: [], evita: [] };
    const chip = (lista, scelti, gruppo) => lista.map(([v, l]) =>
      `<button class="cp-chip" data-cp-gusto="${gruppo}" data-valore="${F.esc(v)}" aria-pressed="${scelti.includes(v)}">${F.esc(l)}</button>`).join('');
    dialog.innerHTML = testa(`Gusti di ${nome()}`, 'Partono già impostati. Se cambi qualcosa, resta salvato nel tuo profilo.') + `
      <div class="cp-corpo">
        <label class="cp-nome">Nome<input type="text" maxlength="30" value="${F.esc(c.nome)}" placeholder="Come si chiama?"></label>
        <h3>Cosa ama</h3><div class="cp-chips">${chip(AMA, c.ama || [], 'ama')}</div>
        <h3>Cosa di solito evita</h3><div class="cp-chips">${chip(EVITA, c.evita || [], 'evita')}</div>
        <p class="nota">Niente viene escluso: quello che evita pesa meno, quello che ama pesa di più.${Object.keys(votiPia()).length ? ` ${F.esc(c.nome || 'Pia')} ha già votato ${Object.keys(votiPia()).length} film: le sue stelle affinano questi gusti.` : ''}</p>
      </div>
      <footer class="cp-piede"><button class="btn btn-primary" data-cp-salva-gusti>Salva</button></footer>`;
  }

  function disegna() {
    if (!dialog) return;
    if (passo === -1) return disegnaGusti();
    if (passo >= DOMANDE.length) return disegnaRisultati();
    const d = DOMANDE[passo];
    const risposteD = typeof d.risposte === 'function' ? d.risposte() : d.risposte;
    dialog.innerHTML = testa(`Serata con ${nome()}`, `Domanda ${passo + 1} di ${DOMANDE.length}`) + `
      <div class="cp-barra"><span style="width:${(passo / DOMANDE.length) * 100}%"></span></div>
      <div class="cp-corpo cp-domanda">
        <h2>${F.esc(d.testo)}</h2>
        ${d.singola ? '' : '<p class="nota">Puoi sceglierne più di una.</p>'}
        <div class="cp-risposte">${risposteD.map(([v, l]) =>
          `<button class="cp-risposta" data-cp-risposta="${v}" aria-pressed="${[].concat(risposte[d.id] || []).includes(v)}">${F.esc(l)}</button>`).join('')}
          <button class="cp-risposta cp-tutto" data-cp-risposta="tutto" aria-pressed="${risposte[d.id] === 'tutto'}">Va bene tutto</button></div>
      </div>
      <footer class="cp-piede">
        ${passo > 0 ? '<button class="btn btn-ghost" data-cp-indietro>Indietro</button>' : `<button class="btn btn-ghost" data-cp-gusti>Gusti di ${F.esc(nome())}</button>`}
        ${d.singola ? '' : `<button class="btn btn-primary" data-cp-avanti ${Array.isArray(risposte[d.id]) && risposte[d.id].length ? '' : 'disabled'}>Avanti</button>`}
      </footer>`;
  }

  async function calcola() {
    dialog.innerHTML = testa(`Serata con ${nome()}`) + '<div class="cp-corpo"><p class="nota">Cerco il film giusto per voi due…</p></div>';
    if (!fonti) await carica();
    proposte = classifica(risposte);
    mostrate = 0;
    disegnaRisultati();
  }

  function dove(x) {
    const f = x.f;
    if (x.fonte === 'lista') return 'Dalla tua lista Sul divano';
    if (x.fonte === 'rivedere') return `Già visto da te · ${F.stelleTesto ? F.stelleTesto(f.user?.myRating) : f.user?.myRating + ' stelle'}`;
    if (x.fonte === 'sala') return 'Al cinema in questi giorni';
    if (x.fonte === 'streaming') {
      const miei = (Store.profilo()?.servizi || []).filter(s => (f.servizi || []).includes(s));
      return 'Su ' + (miei.length ? miei : f.servizi).slice(0, 2).join(', ');
    }
    return 'Da recuperare';
  }

  function disegnaRisultati() {
    if (!dialog) return;
    const gruppo = proposte.slice(mostrate, mostrate + QUANTE);
    const etichetteAma = new Map(AMA);
    dialog.innerHTML = testa('Per voi stasera', `Proposte per te e ${nome()}`) + `
      <div class="cp-corpo cp-risultati">${gruppo.map(x => {
        const f = x.f, anno = (f.release || '').slice(0, 4);
        const presente = Store.haFilm(f.tmdbId);
        return `<article class="cp-film">
          <div class="cp-poster">${f.poster ? `<img loading="lazy" alt="" src="${F.esc(F.poster(f, 'w342'))}" onerror="this.remove()">` : ''}</div>
          <div class="cp-info">
            <small>${F.esc(dove(x))}${x.scommessa ? ' · <b>Scommessa</b>' : ''}</small>
            <h3>${F.esc(f.title)}${anno ? ` <span>${anno}</span>` : ''}${f.runtime ? ` <span>· ${F.esc(F.durata(f.runtime))}</span>` : ''}</h3>
            ${F.genereTrama(f)}
            ${x.piace.length ? `<p class="cp-lei">Per ${F.esc(nome())}: ${F.esc(x.piace.slice(0, 2).map(t => (etichetteAma.get(t) || t).toLowerCase()).join(', '))}</p>` : ''}
            ${votando === f.tmdbId ? `<div class="cp-stelle"><span>${faseVoto === 'mio' ? 'Le tue stelle?' : `E le stelle di ${F.esc(nome())}?`}</span>
              ${[1, 2, 3, 4, 5].map(n => `<button class="btn btn-ghost" data-cp-stelle="${n}" title="${F.esc(F.STELLE?.[n] || n + ' stelle')}">${'★'.repeat(n)}</button>`).join('')}
              <button class="btn btn-ghost" data-cp-stelle="0">${faseVoto === 'mio' ? 'Senza voto' : 'Non l’ha visto'}</button></div>` : `<div class="st-azioni">
              ${!presente ? F.bottoneDivano(`data-cp-aggiungi="${f.tmdbId}"`)
                : x.fonte === 'rivedere' && !f.user?.rewatch ? F.bottoneDivano(`data-cp-rivedere="${F.esc(f.id)}"`)
                : x.fonte === 'rivedere' ? '<span class="nota">Sul divano, da rivedere</span>' : ''}
              ${x.fonte !== 'rivedere' ? `<button class="btn btn-ghost" data-cp-visto="${f.tmdbId}">✓ Già visto</button>` : ''}
              ${F.linkTrailer(f)}
              ${presente && f.id ? `<button class="btn btn-ghost" data-open="${F.esc(f.id)}" data-cp-chiudi>Scheda</button>` : ''}
            </div>`}
          </div>
        </article>`;
      }).join('') || '<p class="nota">Non ho trovato abbastanza film. Prova a cambiare qualche risposta.</p>'}</div>
      <footer class="cp-piede">
        <button class="btn btn-ghost" data-cp-rifai>Rifai le domande</button>
        ${proposte.length > mostrate + QUANTE ? '<button class="btn btn-primary" data-cp-altre>Altre proposte</button>' : ''}
      </footer>`;
  }

  function clic(e) {
    if (e.target === dialog) { dialog.close(); return; }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-cp-chiudi]')) { dialog.close(); return; }
    const avanti = () => { passo++; if (passo >= DOMANDE.length) calcola(); else disegna(); };
    if (b.dataset.cpRisposta) {
      const d = DOMANDE[passo], v = b.dataset.cpRisposta;
      // "Va bene tutto" e le domande a scelta singola passano subito alla successiva.
      if (v === 'tutto' || d.singola) { risposte[d.id] = v === 'tutto' ? 'tutto' : [v]; return avanti(); }
      const prima = Array.isArray(risposte[d.id]) ? risposte[d.id] : [];
      risposte[d.id] = prima.includes(v) ? prima.filter(x => x !== v) : [...prima, v];
      disegna();
      return;
    }
    if (b.matches('[data-cp-avanti]')) return avanti();
    if (b.matches('[data-cp-indietro]')) { passo = Math.max(0, passo - 1); disegna(); return; }
    if (b.matches('[data-cp-gusti]')) { passo = -1; disegna(); return; }
    if (b.dataset.cpGusto) { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); return; }
    if (b.matches('[data-cp-salva-gusti]')) {
      const scelti = g => [...dialog.querySelectorAll(`[data-cp-gusto="${g}"][aria-pressed="true"]`)].map(x => x.dataset.valore);
      const nuovoNome = dialog.querySelector('.cp-nome input').value.trim() || 'Pia';
      Store.salvaProfilo({ ...Store.profilo(), coppia: { nome: nuovoNome, ama: scelti('ama'), evita: scelti('evita') } });
      passo = 0; disegna(); invito(!invitoEl?.hidden);
      return;
    }
    if (b.matches('[data-cp-rifai]')) { passo = 0; risposte = {}; disegna(); return; }
    if (b.matches('[data-cp-altre]')) { mostrate += QUANTE; disegnaRisultati(); dialog.querySelector('.cp-corpo')?.scrollTo(0, 0); return; }
    if (b.dataset.cpVisto) { votando = Number(b.dataset.cpVisto); faseVoto = 'mio'; disegnaRisultati(); return; }
    if (b.dataset.cpStelle !== undefined && votando && faseVoto === 'mio') {
      mieStelle = Number(b.dataset.cpStelle); faseVoto = 'pia'; disegnaRisultati(); return;
    }
    if (b.dataset.cpStelle !== undefined && votando) {
      const x = proposte.find(p => p.f.tmdbId === votando);
      const stellePia = Number(b.dataset.cpStelle);
      votando = null; faseVoto = 'mio';
      if (!x) return disegnaRisultati();
      const precedente = votiPia()[x.f.tmdbId];
      const { arrivi, servizi, vistoIl, stimato, popularity, rango, votiAl, backdrop, trama, temi: _t, user, ...base } = x.f;
      const id = Store.aggiungi({ ...base, plot: x.f.plot || trama || null, cast: base.cast || (x.f.castDetail || []).map(c => c.name || c) }, 'visto');
      if (mieStelle) Store.setRating(id, mieStelle);
      if (stellePia) votaPia(x.f, stellePia);
      // Un film già visto esce dalle proposte: al suo posto arriva il successivo.
      const indice = proposte.indexOf(x);
      proposte.splice(indice, 1);
      disegnaRisultati();
      Avviso.mostra(`${F.esc(x.f.title)} segnato come visto`, 'Annulla', () => {
        Store.disfaAggiunta(id);
        if (stellePia) {
          const voti = { ...votiPia() };
          if (precedente) voti[x.f.tmdbId] = precedente;
          else delete voti[x.f.tmdbId];
          Store.salvaProfilo({ ...Store.profilo(), votiCoppia: voti });
        }
        proposte.splice(indice, 0, x);
        disegnaRisultati();
      });
      return;
    }
    if (b.dataset.cpRivedere) {
      const id = b.dataset.cpRivedere;
      const m = Store.byId(id);
      if (!m) return;
      if (m.user.rewatch) return;
      Store.toggleRewatch(id);
      const x = proposte.find(p => p.f.id === id);
      if (x) x.f = { ...x.f, user: { ...x.f.user, rewatch: true } };
      disegnaRisultati();
      Avviso.mostra(`${F.esc(m.title)} sul divano, da rivedere`, 'Annulla', () => {
        if (Store.byId(id)?.user.rewatch) Store.toggleRewatch(id);
        if (x) x.f = { ...x.f, user: m.user };
        disegnaRisultati();
      });
      return;
    }
    if (b.dataset.cpAggiungi) {
      const x = proposte.find(p => p.f.tmdbId === Number(b.dataset.cpAggiungi));
      if (!x) return;
      const { arrivi, servizi, vistoIl, stimato, popularity, rango, votiAl, backdrop, trama, temi: _t, ...base } = x.f;
      const aggiunto = Store.aggiungi({ ...base, plot: x.f.plot || trama || null, cast: base.cast || (x.f.castDetail || []).map(c => c.name || c) }, 'casa');
      disegnaRisultati();
      Avviso.mostra(`${F.esc(x.f.title)} aggiunto`, 'Annulla', () => { Store.disfaAggiunta(aggiunto); disegnaRisultati(); });
    }
  }

  document.addEventListener('click', e => { if (e.target.closest('[data-coppia]')) apri(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) fonti = null; });

  return { apri, invito, temi, nome, votoPia, votaPia };
})();
