/* Il server decide l'ammissione. Mai inizializzare Store prima della verifica. */
(() => {
  const el = id => document.getElementById(id);
  const porta = el('accesso'), app = el('cineteca'), messaggio = el('accesso-info');
  const account = el('account'), form = el('accesso-form'), cambia = porta.querySelector('[data-sessione]');
  const led = el('stato-dati'), info = el('dati-info');
  const url = new URL('./', location.href).href;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  el('riprova').onclick = () => location.replace(url);
  function blocca(testo) {
    app.hidden = app.inert = true;
    porta.hidden = false;
    Profilo.chiudi();
    el('importazione').hidden = form.hidden = true;
    messaggio.textContent = testo;
    el('riprova').hidden = false;
  }
  const storageKey = 'cineteca-auth-v3';
  let sb;
  try {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth:{storageKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}
    });
  } catch {
    blocca('Accesso non disponibile. Controlla la rete e la memoria del browser.');
    return;
  }
  /* Ricerca su tutto TMDB tramite la funzione Supabase "tmdb": la
     chiave resta sul server e risponde solo a chi ha accesso. */
  window.Tmdb = {
    async chiedi(parametri) {
      const { data, error } = await sb.functions.invoke(`tmdb?${new URLSearchParams(parametri)}`, { method: 'GET' });
      if (error) throw error;
      return data;
    },
    cerca: testo => window.Tmdb.chiedi({ cerca: testo }).then(d => d.risultati || []),
    film: id => window.Tmdb.chiedi({ film: id }).then(d => d.film),
    trailer: id => window.Tmdb.chiedi({ trailer: id }).then(d => d.trailer || null)
  };
  /* Un trailer senza link diretto si cerca su TMDB al tocco. La finestra
     si apre subito, altrimenti Safari la blocca; se TMDB non ne ha uno,
     resta la ricerca su YouTube del link originale. */
  const trailerTrovati = new Map();
  document.addEventListener('click', async e => {
    const a = e.target.closest('a[data-trailer-id]');
    if (!a) return;
    const id = Number(a.dataset.trailerId);
    e.preventDefault();
    const finestra = window.open('about:blank', '_blank');
    let url = trailerTrovati.get(id);
    if (url === undefined) {
      url = await window.Tmdb.trailer(id).catch(() => null);
      trailerTrovati.set(id, url);
    }
    const meta = url || a.href;
    if (finestra) finestra.location.href = meta; else location.href = meta;
  });
  let uid, ruolo, base, attivo = false, avviato = false, fusione = false;
  let timer, revisione = 0, coda = Promise.resolve(), ultima = '', stato = 'invio';
  const etichette = { collegato:'Sincronizzato', invio:'Sincronizzo', errore:'Errore', offline:'Offline' };

  let pendenti = 0;
  window.puoAggiornare = () => attivo && avviato && !pendenti && stato === 'collegato' && Store.localeOk() && navigator.onLine;

  function segnala(nuovo) {
    stato = nuovo;
    if (nuovo === 'collegato') ultima = new Date().toLocaleString('it-IT', {dateStyle:'short',timeStyle:'short'});
    const online = navigator.onLine;
    const spia = !Store.localeOk() ? 'errore' : !online ? 'offline' : stato;
    led.dataset.stato = spia;
    led.querySelector('.brand-stato').textContent = etichette[spia];
    const testo = [online ? 'Online' : 'Offline', Store.localeOk() ? 'Copia locale disponibile' : 'Errore nel salvataggio locale',
      online ? etichette[stato] : 'Sincronizzazione in pausa'];
    if (ultima) testo.push('Ultima conferma ' + ultima);
    led.title = testo.join(' · ');
    led.setAttribute('aria-label','Cineteca · ' + led.title);
    info.querySelector('p').textContent = testo.join('\n');
    info.querySelector('button').hidden = !online || stato === 'invio';
    const p = Store.profilo();
    if (p) info.querySelector('strong').textContent = p.avatar + ' ' + p.nick;
    if (p) account.querySelector('strong').textContent = p.avatar + ' ' + p.nick;
  }
  function apri(visibile) {
    info.hidden = !visibile;
    led.setAttribute('aria-expanded',String(visibile));
  }
  led.onclick = () => apri(info.hidden);
  document.addEventListener('click', e => {
    if (!led.contains(e.target) && !info.contains(e.target)) apri(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !info.hidden) { apri(false); led.focus(); }
  });

  function ferma(testo) {
    attivo = false;
    clearTimeout(timer);
    blocca(testo);
  }
  async function permesso() {
    const { data, error } = await sb.rpc('cineteca_accesso');
    if (error) throw error;
    if (!data || data.user_id !== uid || !['titolare','invitato'].includes(data.ruolo)) {
      ferma('Questo account non ha un invito attivo per Cineteca.');
      return null;
    }
    return data;
  }
  function unisci(remoto) {
    fusione = true;
    try {
      if (Store.fondi(remoto) && avviato) document.dispatchEvent(new Event('cineteca:aggiornato'));
    } finally { fusione = false; }
  }
  function sincronizzaOra() {
    clearTimeout(timer);
    pendenti++;
    coda = coda.then(async () => {
      if (!attivo) return;
      if (!navigator.onLine) { segnala('offline'); return; }
      const versione = revisione;
      segnala('invio');
      const accesso = await permesso();
      if (!attivo || !accesso) return;
      if (ruolo !== accesso.ruolo) return ferma('Autorizzazioni cambiate. Riapri Cineteca.');
      await sincronizza(sb, uid, () => attivo, unisci);
      if (attivo) segnala(versione === revisione ? 'collegato' : 'invio');
    }).catch(err => {
      if (err?.code === '42501') ferma('Accesso non autorizzato. Verifica il tuo invito.');
      if (attivo) segnala('errore');
    }).finally(() => { pendenti--; });
    return coda;
  }
  Store.subscribe(() => {
    if (!attivo || fusione) return;
    revisione++;
    segnala('invio');
    clearTimeout(timer);
    timer = setTimeout(sincronizzaOra, 400);
  });
  info.querySelector('button').onclick = sincronizzaOra;
  window.addEventListener('online', sincronizzaOra);
  window.addEventListener('offline', () => { if (attivo) segnala('offline'); });
  document.addEventListener('visibilitychange', () => {
    if (attivo && (!document.hidden || stato === 'invio')) sincronizzaOra();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  window.addEventListener('pagehide', () => { app.hidden = true; });

  function esporta(dati) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ base, dati })], {type:'application/json'}));
    a.download = 'cineteca-privata-' + Programmazione.oggi() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  // Nessun dato del vecchio browser passa automaticamente a chi accede per primo.
  async function importa() {
    if (ruolo !== 'titolare') return;
    const flag = Store.chiave('importazione');
    if (localStorage.getItem(flag)) return;
    const copia = JSON.parse(localStorage.getItem('cineteca:v1') || 'null');
    if (!copia?.movies) return;
    messaggio.textContent = 'C’è una copia della vecchia Cineteca in questo browser. Se è tua, uniscila al cloud. Per ciascun film si conserva la modifica più recente. La copia precedente rimane intatta.';
    el('importazione').hidden = false;
    el('archivio').onclick = () => esporta(copia);
    const accetta = await new Promise(resolve => {
      el('unisci').onclick = () => resolve(true);
      el('ignora').onclick = () => resolve(false);
    });
    el('importazione').hidden = true;
    if (!attivo) return;
    if (accetta) {
      unisci(copia);
      await sincronizzaOra();
      if (stato !== 'collegato' || !attivo) throw Error('Importazione sospesa');
    }
    localStorage.setItem(flag,accetta ? 'unita' : 'ignorata');
  }

  async function esci() {
    if (attivo && avviato) {
      await sincronizzaOra();
      if (attivo && stato !== 'collegato' &&
        !confirm('Sincronizzazione non confermata. Esci conservando la copia in questo browser?')) return;
    }
    ferma('Chiusura della sessione.');
    const {error} = await sb.auth.signOut({scope:'local'});
    if (error) return blocca('Uscita non confermata. Riprova con la rete attiva.');
    location.replace(url);
  }
  account.innerHTML = '<details class="acc-box"><summary><strong></strong><span>Account</span></summary><div class="acc-azioni"><button class="btn btn-ghost" data-sessione="modifica">Modifica profilo</button><button class="btn btn-ghost" data-sessione="backup">Esporta dati</button><button class="btn btn-ghost" data-sessione="codice">Cambia codice</button><button class="btn btn-ghost" data-aggiorna-app>↻ Aggiorna app</button><button class="btn btn-ghost" data-sessione="esci">Esci</button></div></details>';
  document.querySelectorAll('[data-sessione]').forEach(btn => btn.onclick = () => {
    apri(false);
    if (btn.dataset.sessione === 'esci') return esci();
    if (!attivo) return;
    if (btn.dataset.sessione === 'backup') return esporta(Store.stato());
    if (btn.dataset.sessione === 'codice') return cambiaCodice();
    Profilo.apri(Store.profilo(), p => {
      Store.salvaProfilo(p);
      document.dispatchEvent(new Event('cineteca:aggiornato'));
    }, () => {});
  });

  form.onsubmit = async e => {
    e.preventDefault();
    const bottone = form.querySelector('button');
    const campo = el('codice-accesso');
    bottone.disabled = true;
    try {
      const {error} = await sb.auth.signInWithPassword({email:ACCESSO_EMAIL, password:campo.value});
      if (error?.status === 429) messaggio.textContent = 'Troppi tentativi. Aspetta qualche minuto e riprova.';
      else if (error && (!error.status || error.status >= 500)) throw error;
      else if (error) { messaggio.textContent = 'Codice non corretto.'; campo.select(); }
    } catch { messaggio.textContent = 'Accesso non riuscito. Controlla la connessione e riprova.'; }
    finally { bottone.disabled = false; }
  };
  /* Cambia il codice dall'app, già dentro: il nuovo vale su tutti i dispositivi. */
  async function cambiaCodice() {
    const nuovo = prompt('Nuovo codice di accesso (almeno 8 caratteri):');
    if (nuovo === null) return;
    if (nuovo.length < 8) return alert('Il codice deve avere almeno 8 caratteri.');
    if (prompt('Ripeti il nuovo codice:') !== nuovo) return alert('I due codici non coincidono. Nessuna modifica.');
    const {error} = await sb.auth.updateUser({password:nuovo});
    alert(error ? 'Codice non cambiato: ' + error.message : 'Codice aggiornato. Usalo per entrare dagli altri dispositivi.');
  }
  async function entra(id) {
    uid = id;
    cambia.hidden = false;
    form.hidden = true;
    const accesso = await permesso();
    if (!accesso || uid !== id) return;
    ruolo = accesso.ruolo;
    base = ruolo === 'titolare' ? accesso.base : {};
    await Store.init(id,base);
    if (uid !== id) return;
    attivo = true;
    await sincronizzaOra();
    if (!attivo) return;
    if (stato !== 'collegato') throw Error('Lettura non confermata');
    await importa();
    if (!attivo) return;
    if (!Store.profilo()) {
      const iniziale = ruolo === 'titolare' ? {sale:Programmazione.sale.slice()} : {};
      const p = await new Promise(resolve => Profilo.apri(iniziale,resolve,() => resolve(null)));
      if (!attivo) return;
      if (!p) return esci();
      Store.salvaProfilo(p);
      await sincronizzaOra();
    }
    if (!attivo) return;
    await avviaCineteca();
    if (!attivo) return;
    avviato = true;
    segnala(stato);
    porta.hidden = true;
    app.hidden = app.inert = false;
  }
  sb.auth.onAuthStateChange((evento, sessione) => {
    const nuovo = sessione?.user?.id;
    if (uid && nuovo !== uid) {
      uid = null;
      ferma('Sessione cambiata.');
      location.replace(url);
      return;
    }
    if (uid) return;
    if (!nuovo) {
      form.hidden = false;
      messaggio.textContent = 'Inserisci il tuo codice. Lo chiede una volta sola per dispositivo.';
      return;
    }
    // Supabase rilascia il lock di autenticazione al termine del callback.
    uid = nuovo;
    setTimeout(() => {
      if (uid === nuovo) entra(nuovo).catch(() => ferma('Impossibile verificare il profilo. Controlla la rete o contatta chi ti ha invitato.'));
    }, 0);
  });
})();
