/* Offerte italiane. I prezzi sono in centesimi e riguardano solo il noleggio. */
const Divano = (() => {
  const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
  const nomi = { 'Disney Plus':'Disney+', 'Amazon Prime Video':'Prime Video',
    'Amazon Prime Video with Ads':'Prime Video', 'Paramount Plus':'Paramount+', 'Now TV':'NOW' };
  const nome = n => nomi[n] || n;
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
    return { inclusi, gratis, noleggi, minimo:noleggi[0]?.[1] ?? null };
  }

  // Loghi del catalogo italiano JustWatch, inclusi i canali venduti a parte.
  const loghi = new Map(Object.entries({
    'Prime Video':'amazonprimevideo', 'Amazon Video':'amazon', 'Apple TV Store':'itunes',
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

  function mostra(m, esteso = false) {
    const o = offerte(m);
    const righe = [];
    function gruppo(tipo, servizi) {
      if (!servizi.length) return;
      if (esteso) {
        for (const s of servizi) righe.push(`<div>${logo(s, true)}<small>${tipo}</small></div>`);
      } else {
        const altri = servizi.length - 2;
        righe.push(`<div>${servizi.slice(0, 2).map(s => logo(s)).join('')}${altri > 0 ? '+' + altri : ''} <small>${tipo}</small></div>`);
      }
    }
    if (o) {
      gruppo('Gratis', o.gratis);
      gruppo('Incluso', o.inclusi);
      for (const [s, cent] of esteso ? o.noleggi : o.noleggi.slice(0, 1)) {
        const costo = cent ? (esteso ? ' ' : ' da ') + prezzo(cent) : '';
        const basso = cent != null && cent <= 99;
        righe.push(`<div class="${basso ? 'prezzo-basso' : ''}">${logo(s, esteso)}<small>Noleggio${costo}</small></div>`);
      }
    }
    const attesa = `<div class="attesa-offerta"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>${o ? 'Ancora non disponibile' : 'Da verificare'}</div>`;
    const testo = `<div class="disponibile">${righe.join('') || attesa}</div>`;
    if (!esteso) return testo;
    const cerca = 'https://www.justwatch.com/it/cerca?q=' + encodeURIComponent(m.title);
    const link = /^https:\/\/(www\.justwatch\.com\/it\/film\/|www\.themoviedb\.org\/movie\/)/.test(m.offerte?.url) ? m.offerte.url : cerca;
    const fonte = link.includes('themoviedb.org') ? 'TMDB · JustWatch' : 'JustWatch';
    const vai = `<a href="${F.esc(link)}" target="_blank" rel="noopener">${fonte} ↗</a>`;
    const verifica = o ? ' · Verifica del ' + F.dataBreve(new Date(m.offerte.verifica)) : '';
    return `<section class="d-section"><h4>Dove vederlo in Italia</h4>
      ${testo}
      <p class="fonte-offerte">${vai}${verifica}. Prezzi e piani possono cambiare.</p></section>`;
  }
  return { offerte, mostra, logo };
})();
