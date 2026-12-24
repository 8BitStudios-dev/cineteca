/* ══════════════════════════════════════════════════════════
   gusti.js — "I tuoi gusti" in Per te

   Un ritratto scritto in prosa, il confronto con la critica ridotto
   agli estremi e una serie di statistiche brevi. Tutto si calcola nel
   browser dai film visti e dalle stelle: niente esce dal dispositivo.
   ══════════════════════════════════════════════════════════ */
const Gusti = (() => {
  const MIN = 3;                       // film minimi per un giudizio su un gruppo
  const LOTR = 558;                    // la trilogia del Signore degli Anelli in sala, in minuti

  const media = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const uno = n => n.toFixed(1).replace('.', ',');
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const b = t => `<b>${F.esc(t)}</b>`;
  const anno = m => Number(String(m.release || m.releaseDate || '').slice(0, 4)) || null;
  const voti = m => m.imdbVotes || m.tmdbVotes || 0;
  const cast = m => (m.castDetail?.length ? m.castDetail.map(c => c.name) : m.cast || []).slice(0, 6);
  const elenca = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] || '';
  const critica = m => {
    const c = [m.rtScore, m.metascore].filter(x => x != null);
    return c.length ? Math.round(media(c)) : null;
  };

  // Raggruppa i film votati per chiave (genere, attore…) con media stelle.
  function gruppi(film, chiavi) {
    const g = new Map();
    for (const m of film) for (const k of new Set(chiavi(m))) {
      if (!k) continue;
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(m);
    }
    return [...g].map(([nome, l]) => ({ nome, film: l, n: l.length, media: media(l.map(m => m.user.myRating)) }));
  }

  /* ── il ritratto in prosa ─────────────────────────────── */
  function ritratto(visti, votati, scarto) {
    if (visti.length < 5) return '<p class="nota">Segna almeno cinque film come visti e qui comparirà il tuo ritratto.</p>';
    const frasi = [];
    const generi = gruppi(visti, m => m.genres).sort((x, y) => y.n - x.n);
    const top = generi.slice(0, 3);
    if (top.length) frasi.push(`Su ${b(visti.length)} film visti ti muovi soprattutto tra ${elenca(top.map(g => b(g.nome.toLowerCase())))}: insieme fanno ${pct(new Set(top.flatMap(g => g.film)).size, visti.length)}% di quello che guardi.`);

    if (votati.length >= 10) {
      const m = media(votati.map(x => x.user.myRating));
      const massimi = votati.filter(x => x.user.myRating === 5).length;
      const cinque = pct(massimi, votati.length);
      frasi.push(m >= 3.6 ? `Sei un giudice generoso: la tua media è ${b(uno(m) + ' stelle')} e ${massimi ? 'dai il massimo a un film su ' + Math.round(votati.length / massimi) : 'non hai ancora dato cinque stelle'}.`
        : m <= 2.8 ? `Sei un giudice severo: la tua media è ${b(uno(m) + ' stelle')} e le cinque stelle le concedi solo al ${cinque}% dei film.`
        : `Hai la mano equilibrata: media di ${b(uno(m) + ' stelle')}, con un ${cinque}% di film da cinque stelle.`);
    }
    if (scarto != null) frasi.push(scarto > 8 ? `Rispetto alla critica sei più indulgente, di circa ${scarto} punti su cento.`
      : scarto < -8 ? `Rispetto alla critica sei più esigente, di circa ${Math.abs(scarto)} punti su cento.`
      : 'Con la critica vai abbastanza d’accordo.');

    const dec = decennio(votati);
    if (dec) frasi.push(`Il tuo decennio del cuore sono gli ${b(dec.nome)}, dove la media sale a ${uno(dec.media)} stelle.`);

    const registi = gruppi(visti, m => [m.director]).filter(g => g.n >= MIN).sort((x, y) => y.n - x.n).slice(0, 2);
    if (registi.length) frasi.push(`Torni spesso da ${elenca(registi.map(g => `${b(g.nome)} (${g.n} film)`))}.`);

    // Le eccezioni: un genere che di solito non ami, ma con qualche cinque stelle.
    const votGen = gruppi(votati, m => m.genres).filter(g => g.n >= 5);
    const soglia = Math.max(5, Math.ceil(votati.length * 0.02));
    const preferiti = votGen.filter(g => g.n >= soglia)
      .sort((a,b) => b.media - a.media || b.n - a.n).slice(0,3);
    if (preferiti.length) frasi.push(`I generi con i voti più alti tra quelli con almeno ${soglia} voti sono ${elenca(preferiti.map(g => b(g.nome) + ' (' + uno(g.media) + ' su 5, ' + g.n + ' voti)'))}.`);
    const ecc = votGen.filter(g => g.media < 3).map(g => ({ g, top: g.film.filter(m => m.user.myRating === 5) }))
      .find(x => x.top.length);
    if (ecc) frasi.push(`I film di genere ${ecc.g.nome.toLowerCase()} di solito non ti convincono, ma per ${elenca(ecc.top.slice(0, 2).map(m => b(m.title)))} fai un’eccezione.`);

    const fuori = visti.filter(m => (m.countries || []).length && !m.countries.some(c => /^(USA|United States)/.test(c)));
    const ita = visti.filter(m => (m.countries || []).includes('Italia'));
    frasi.push(`Il ${pct(fuori.length, visti.length)}% dei tuoi film non viene dagli Stati Uniti${ita.length === 1 ? ', e uno è italiano' : ita.length ? `, e ${ita.length} sono italiani` : ''}.`);

    const durate = visti.map(m => m.runtime).filter(Boolean);
    if (durate.length) {
      const d = Math.round(media(durate));
      frasi.push(d > 125 ? `Non ti spaventano i film lunghi: la tua durata media è ${F.durata(d)}.`
        : `La tua misura ideale è intorno a ${F.durata(d)}.`);
    }
    return `<p class="gusti-prosa">${frasi.join(' ')}</p>`;
  }

  function decennio(votati) {
    const g = gruppi(votati, m => anno(m) ? [`${String(Math.floor(anno(m) / 10) * 10).slice(2)}`] : [])
      .filter(x => x.n >= 5).sort((x, y) => y.media - x.media);
    if (g.length < 2) return null;          // con un solo decennio non c'è un preferito
    return { ...g[0], nome: `anni ${({ '00': '2000', '10': '2010', '20': '2020' })[g[0].nome] || g[0].nome}` };
  }

  /* ── tu contro la critica: solo gli estremi ──────────── */
  function controCritica(votati) {
    const con = votati.filter(m => critica(m) != null).map(m => {
      const mio = F.stellePercento(m.user.myRating);
      return { m, mio, critica: critica(m), delta: Math.round(mio - critica(m)) };
    }).sort((x, y) => y.delta - x.delta);
    if (con.length < 6) return '';
    const n = Math.min(5, Math.floor(con.length / 2));
    const voci = [...con.slice(0, n), ...con.slice(-n)];
    return `<section class="s-block">
      <h3>Tu contro la critica</h3>
      <div class="s-panel">
        ${Chart.manubri(
          voci.map(v => ({ id: v.m.id, titolo: v.m.title, mio: Math.round(v.mio), critica: v.critica })),
          [{ chiave: 'mio', nome: 'il tuo voto', colore: '#FED035' },
           { chiave: 'critica', nome: 'la critica', colore: '#01E3FC' }]
        )}
        <p class="nota">In alto i ${n} film che hai amato più della critica, in basso i ${n} su cui sei stato più duro.</p>
      </div>
    </section>`;
  }

  /* ── le statistiche ──────────────────────────────────── */
  function barre(righe) {
    const max = Math.max(...righe.map(r => r.valore), 1);
    return `<div class="gusti-barre">${righe.map(r => `<div class="gusti-barra">
      <span>${r.etichetta}</span><i style="--w:${Math.round(r.valore / max * 100)}%"></i><em>${r.testo}</em></div>`).join('')}</div>`;
  }

  function statistiche(tutti, visti, votati) {
    const s = [];
    const add = (titolo, corpo) => corpo && s.push(`<article class="gusti-stat"><h4>${titolo}</h4>${corpo}</article>`);
    const titoli = l => elenca(l.map(m => b(m.title)));

    // 2. decennio
    const dec = decennio(votati);
    add('Decennio del cuore', dec && `<p>Gli ${b(dec.nome)}: ${dec.n} film votati, media ${uno(dec.media)} stelle.</p>`);

    // 3 e 4. generi sottovalutati e deludenti
    const gen = gruppi(votati, m => m.genres).filter(g => g.n >= MIN);
    const perN = [...gen].sort((x, y) => x.n - y.n);
    const pochi = perN.slice(0, Math.ceil(perN.length / 2)).sort((x, y) => y.media - x.media)[0];
    add('Il genere che sottovaluti', pochi && `<p>${b(pochi.nome)}: ne guardi pochi (${pochi.n}) ma li voti ${uno(pochi.media)} stelle di media. Forse merita più spazio.</p>`);
    const tanti = [...gen].sort((x, y) => y.n - x.n).slice(0, 6).sort((x, y) => x.media - y.media)[0];
    add('Il genere che ti delude', tanti && `<p>${b(tanti.nome)}: è fra i più visti (${tanti.n}) ma si ferma a ${uno(tanti.media)} stelle di media.</p>`);

    // 5. bastian contrario
    const contro = votati.filter(m => m.user.myRating <= 2 && ((m.rtScore ?? 0) >= 85 || (m.imdbRating ?? 0) >= 7.8))
      .sort((x, y) => (y.rtScore ?? 0) - (x.rtScore ?? 0)).slice(0, 3);
    add('Bastian contrario', contro.length && `<p>Piacciono a quasi tutti, non a te: ${titoli(contro)}.</p>`);

    // 6. perle nascoste
    const perle = votati.filter(m => m.user.myRating === 5 && voti(m)).sort((x, y) => voti(x) - voti(y)).slice(0, 3);
    add('Perle nascoste', perle.length && `<p>Cinque stelle a film che hanno visto in pochi: ${titoli(perle)}.</p>`);

    // 7. registi
    const reg = gruppi(visti, m => [m.director]).filter(g => g.n >= MIN).sort((x, y) => y.n - x.n)[0];
    if (reg) {
      const v = reg.film.filter(m => m.user.myRating);
      add('Il regista fedele', `<p>${b(reg.nome)}, con ${reg.n} film visti${v.length ? ` e una media di ${uno(media(v.map(m => m.user.myRating)))} stelle` : ''}.</p>`);
    }

    // 8 e 9. attori
    const att = gruppi(votati, cast).filter(g => g.n >= MIN).sort((x, y) => y.media - x.media || y.n - x.n);
    add('Attore portafortuna', att.length && `<p>${b(att[0].nome)}: ${att[0].n} film, media ${uno(att[0].media)} stelle.</p>`);
    const iella = att.at(-1);
    add('Attore iella', att.length > 1 && iella.media < att[0].media && `<p>${b(iella.nome)}: ${iella.n} film, media ${uno(iella.media)} stelle.</p>`);

    // 10. durata ideale
    const fasce = [['Sotto 90′', m => m.runtime < 90], ['90–120′', m => m.runtime >= 90 && m.runtime <= 120], ['Oltre 2 ore', m => m.runtime > 120]]
      .map(([e, f]) => { const l = votati.filter(m => m.runtime && f(m)); return { etichetta: e, valore: l.length >= MIN ? media(l.map(m => m.user.myRating)) : 0, testo: l.length >= MIN ? `${uno(media(l.map(m => m.user.myRating)))} ★` : '–' }; });
    add('Durata ideale', fasce.some(f => f.valore) && barre(fasce));

    // 11. ore davanti allo schermo
    const minuti = visti.reduce((a, m) => a + (m.runtime || 0), 0);
    add('Ore davanti allo schermo', minuti && `<p>${b(Math.round(minuti / 60).toLocaleString('it-IT') + ' ore')}, cioè ${uno(minuti / 1440)} giorni di fila: come guardare ${Math.round(minuti / LOTR)} volte tutta la trilogia del Signore degli Anelli.</p>`);

    // 12. distribuzione delle stelle
    if (votati.length >= 10) add('Come dai le stelle', barre([5, 4, 3, 2, 1].map(n => {
      const c = votati.filter(m => m.user.myRating === n).length;
      return { etichetta: '★'.repeat(n), valore: c, testo: `${pct(c, votati.length)}%` };
    })));

    // 13. nicchia e mainstream
    const conVoti = visti.filter(voti).sort((x, y) => voti(x) - voti(y));
    if (conVoti.length >= 5) add('Nicchia e mainstream', `<p>Il più di nicchia: ${b(conVoti[0].title)}. Il più popolare: ${b(conVoti.at(-1).title)}.</p>`);

    // 14. temi ricorrenti nei film amati
    const amati = votati.filter(m => m.user.myRating >= 4);
    const temi = gruppi(amati, m => m.temi || []).filter(g => g.n >= 2).sort((x, y) => y.n - x.n).slice(0, 4);
    add('Temi che ritornano', temi.length && `<p>Nei film che ami tornano spesso ${elenca(temi.map(t => `${b(t.nome)} (${t.n})`))}.</p>`);

    // 15. anno d'oro
    const anni = gruppi(amati, m => anno(m) ? [String(anno(m))] : []).sort((x, y) => y.n - x.n)[0];
    add('Anno d’oro', anni && anni.n >= 2 && `<p>Il ${b(anni.nome)}, con ${anni.n} film da quattro o cinque stelle.</p>`);

    // 16. affinità con Pia
    const pia = Store.profilo()?.votiCoppia || {};
    const comuni = votati.filter(m => pia[m.tmdbId]?.stelle).map(m => ({ m, d: m.user.myRating - pia[m.tmdbId].stelle }));
    if (comuni.length >= 3) {
      const accordo = pct(comuni.filter(x => Math.abs(x.d) <= 1).length, comuni.length);
      const lite = [...comuni].sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
      add('Affinità con Pia', `<p>Su ${comuni.length} film votati da entrambi siete d’accordo (al massimo una stella di differenza) nel ${b(accordo + '%')} dei casi.${Math.abs(lite.d) >= 2 ? ` Il film che vi divide di più è ${b(lite.m.title)}.` : ''}</p>`);
    } else add('Affinità con Pia', '<p class="nota">Servono almeno tre film votati da entrambi. Pia può dare le sue stelle dalla scheda di un film visto.</p>');

    // 17. coraggio
    const tre = new Set(gruppi(visti, m => m.genres).sort((x, y) => y.n - x.n).slice(0, 3).map(g => g.nome));
    const fuori = visti.filter(m => m.genres?.length && !m.genres.some(g => tre.has(g)));
    add('Indice di coraggio', visti.length >= 10 && `<p>Il ${b(pct(fuori.length, visti.length) + '%')} dei tuoi film sta fuori dai tuoi tre generi più visti.</p>`);

    // 18. prossimo traguardo
    const passo = visti.length < 100 ? 25 : 100;
    const meta = Math.ceil((visti.length + 1) / passo) * passo;
    const mancano = reg ? tutti.filter(m => !m.user.seen && m.director === reg.nome) : [];
    add('Prossimo traguardo', `<p>Ti mancano ${b(String(meta - visti.length))} film per arrivare a ${meta}.${mancano.length ? ` In cineteca hai ancora ${mancano.length} ${mancano.length === 1 ? 'film' : 'film'} di ${F.esc(reg.nome)} da vedere.` : ''}</p>`);

    return s.length ? `<div class="gusti-stats">${s.join('')}</div>` : '';
  }

  function sezione(tutti, profilo) {
    const visti = tutti.filter(m => m.user.seen);
    if (!visti.length) return '';
    const votati = visti.filter(m => m.user.myRating);
    const scarto = Consiglia.ritratto(profilo).scarto;
    return `<section class="ritratto">
      <span class="ph-kicker">Il tuo ritratto</span>
      <p>${b(votati.length)} film votati su ${b(visti.length)} visti</p>
      ${ritratto(visti, votati, scarto)}
    </section>
    ${controCritica(votati)}
    ${statistiche(tutti, visti, votati)}`;
  }

  return { sezione };
})();
