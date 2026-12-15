/* Offerte italiane. I prezzi sono in centesimi e riguardano solo il noleggio. */
const Divano = (() => {
  const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
  const nomi = { 'Apple TV Plus':'Apple TV', 'Apple TV+':'Apple TV', 'Apple iTunes':'Apple TV Store', 'Disney Plus':'Disney+', 'Amazon Prime Video':'Prime Video',
    'Amazon Prime Video with Ads':'Prime Video', 'Paramount Plus':'Paramount+', 'Now TV':'NOW' };
  const nome = n => Object.hasOwn(nomi, n) ? nomi[n] : n;
  const elenco = v => [...new Set(v.map(nome))];
  const prezzo = cent => euro.format(cent / 100);
  function offerte(m, ora = Date.now()) {
    const o = m.offerte;
    const eta = ora - Date.parse(o?.verifica);
    if (!o || !(eta >= 0 && eta < 48 * 3600000)) return null;
    const noleggi = Object.entries(o.noleggi || {}).filter(([,p]) => p === null || (Number.isInteger(p) && p > 0))
      .sort((a,b) => (a[1] ?? Infinity) - (b[1] ?? Infinity));
    const inclusi = elenco(o.inclusi || []);
    const gratis = elenco(o.gratis || []);
    const preferiti = typeof Store === 'undefined' ? [] : Store.profilo()?.servizi || [];
    const miei = preferiti.filter(s => inclusi.includes(s));
    return { inclusi, gratis, miei, noleggi, minimo:noleggi[0]?.[1] ?? null };
  }

  // Loghi del catalogo italiano JustWatch, inclusi i canali venduti a parte.
  const loghi = new Map(Object.entries({
    'Prime Video':'amazonprimevideo', 'Amazon Video':'amazon', 'Apple TV Store':'itunes', 'Apple TV':'appletvplus',
    'Disney+':'disneyplus', Netflix:'netflix', 'Sky Go':'skygo', NOW:'nowtv',
    'HBO Max':'max', 'HBO Max Amazon Channel':'amazonhbomax', Timvision:'timvision',
    'Rakuten TV':'wuaki', CHILI:'chili', 'Paramount+':'paramountplus',
    'Paramount+ Amazon Channel':'amazonparamountplus', 'CG TV STREAMING':'cgtv',
    'iWonder Full Amazon channel':'amazoniwonderfull', 'MGM Plus Amazon Channel':'amazonmgmplus'
  }));
  function logo(servizio, esteso = false) {
    const n = nome(servizio);
    const file = loghi.get(n);
    const etichetta = F.esc(n);
    if (!file) return etichetta;
    return `<img class="logo-servizio" width="30" height="30" src="assets/servizi/${file}.webp" alt="${esteso ? '' : etichetta}" title="${etichetta}">${esteso ? etichetta : ''}`;
  }

  function filtri(o) {
    if (!o) return [];
    const servizi = new Set(o.inclusi);
    if (o.miei.length) servizi.add('I miei abbonamenti');
    if (o.noleggi.some(([n]) => nome(n) === 'Apple TV Store')) servizi.add('Apple TV');
    if (o.gratis.length) servizi.add('Gratis');
    if (o.noleggi.length) servizi.add('Noleggio');
    if (o.minimo != null && o.minimo <= 99) servizi.add('Fino a 0,99 €');
    return [...servizi];
  }

  // Una sola proposta in griglia, con priorità al filtro attivo.
  function sintesi(m, o, filtro) {
    let tipo = 'attesa', titolo = o ? 'Ancora non disponibile' : 'Da verificare';
    let servizi = [], costo = '';
    if (o) {
      const apple = filtro === 'Apple TV';
      const noleggi = apple ? o.noleggi.filter(([n]) => nome(n) === 'Apple TV Store') : o.noleggi;
      const soloNoleggio = filtro === 'Noleggio' || filtro === 'Fino a 0,99 €';
      const incluso = o.inclusi.includes(filtro);
      if (o.miei.length && (!filtro || filtro === 'I miei abbonamenti')) {
        tipo = 'stream'; titolo = 'Nel tuo piano'; servizi = o.miei;
      } else if (o.gratis.length && !apple && !incluso && !soloNoleggio) {
        tipo = 'stream'; titolo = 'Gratis'; servizi = o.gratis;
      } else if (incluso || (o.inclusi.length && !soloNoleggio && !apple)) {
        tipo = 'stream'; titolo = 'Incluso'; servizi = incluso ? [filtro] : o.inclusi;
      } else if (noleggi.length) {
        const [n, cent] = noleggi[0];
        tipo = cent && cent <= 99 ? 'promo' : 'noleggio';
        titolo = 'Noleggio';
        costo = cent ? (apple ? '' : 'da ') + prezzo(cent) : '';
        servizi = [nome(n)];
      }
    }
    const icone = {
      stream:'<path d="M8 5l11 7-11 7Z"/>',
      noleggio:'<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3"/>',
      attesa:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
    };
    const icona = icone[tipo] || icone.noleggio;
    const label = [m.title, titolo, costo, ...servizi, 'Apri disponibilità'].filter(Boolean).join(' · ');
    const marchi = servizi.slice(0,2).map(s => loghi.has(s) ? logo(s) :
      `<b title="${F.esc(s)}">${F.esc(s.slice(0,2))}</b>`).join('');
    return `<button class="offerta offerta-${tipo}" data-open="${F.esc(m.id || '')}" data-offerta aria-label="${F.esc(label)}">
      <svg aria-hidden="true" viewBox="0 0 24 24">${icona}</svg>
      <span>${titolo}${costo ? `<strong>${costo}</strong>` : ''}</span>
      <span class="marchi">${marchi}</span>
    </button>`;
  }

  function mostra(m, esteso = false, filtro = '') {
    const o = offerte(m);
    if (!esteso) return sintesi(m, o, filtro);
    const righe = [];
    if (o) {
      for (const [tipo, servizi] of [['Gratis',o.gratis], ['Incluso',o.inclusi]]) {
        for (const s of servizi) righe.push(`<div>${logo(s, true)}<small>${tipo === 'Incluso' && o.miei.includes(s) ? 'Nel tuo piano' : tipo}</small></div>`);
      }
      for (const [s, cent] of o.noleggi) {
        const basso = cent != null && cent <= 99;
        righe.push(`<div class="${basso ? 'prezzo-basso' : ''}">${logo(s, true)}<small>Noleggio${cent ? ' ' + prezzo(cent) : ''}</small></div>`);
      }
    }
    const attesa = `<div class="attesa-offerta"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>${o ? 'Ancora non disponibile' : 'Da verificare'}</div>`;
    const testo = `<div class="disponibile">${righe.join('') || attesa}</div>`;
    const cerca = 'https://www.justwatch.com/it/cerca?q=' + encodeURIComponent(m.title);
    const link = /^https:\/\/(www\.justwatch\.com\/it\/film\/|www\.themoviedb\.org\/movie\/)/.test(m.offerte?.url) ? m.offerte.url : cerca;
    const fonte = link.includes('themoviedb.org') ? 'TMDB · JustWatch' : 'JustWatch';
    const vai = `<a href="${F.esc(link)}" target="_blank" rel="noopener">${fonte} ↗</a>`;
    const verifica = o ? ' · Verifica del ' + F.dataBreve(new Date(m.offerte.verifica)) : '';
    return `<section class="d-section"><h4>Dove vederlo in Italia</h4>
      ${testo}
      <p class="fonte-offerte">${vai}${verifica}. Prezzi e piani possono cambiare.</p></section>`;
  }
  return { offerte, mostra, logo, filtri };
})();
