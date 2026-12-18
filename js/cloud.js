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
  const installata = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const conferma = el('conferma-app');
  const storageKey = 'cineteca-auth-v3';
  const parametri = new URLSearchParams(location.search);
  const codice = parametri.get('code');
  const valido = valore => /^[a-zA-Z0-9._~-]{16,256}$/.test(valore);
  // Safari e la web app iOS possono avere archivi separati. In Safari
  // non consumare il codice né aprire una sessione già presente.
  function haVerifica() {
    const flusso = parametri.get('sb_flow_id');
    return !!localStorage.getItem(storageKey + (flusso ? '-flow-' + flusso : '') + '-code-verifier');
  }
  function mostraPassaggio() {
    history.replaceState(null, '', url);
    el('titolo-accesso').textContent = 'Completa l’accesso nell’app';
    messaggio.textContent = 'Copia il codice, riapri Cineteca dalla schermata Home e incollalo lì. Il codice è personale e monouso. Non condividerlo.';
    el('passaggio').hidden = false;
    el('torna-accesso').onclick = () => location.replace(url);
    el('copia-accesso').onclick = async () => {
      try {
        await navigator.clipboard.writeText(codice);
        el('copia-accesso').textContent = 'Copiato ✓ Ora riapri l’app';
      } catch {
        const campo = el('codice-manuale');
        campo.hidden = false;
        campo.value = codice;
        campo.focus();
        campo.select();
        messaggio.textContent = 'Copia il testo selezionato e incollalo in Cineteca dalla Home.';
      }
    };
  }
  function attendiCodice() {
    form.hidden = true;
    conferma.hidden = false;
    messaggio.textContent = 'Apri l’ultimo link ricevuto via email. Se si apre Safari, tocca “Copia codice per l’app”, poi torna qui e incollalo.';
  }
  let sb;
  try {
    if (codice && valido(codice) && !haVerifica()) {
      mostraPassaggio();
      return;
    }
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth:{storageKey, flowType:'pkce', persistSession:true}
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
    });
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
  account.innerHTML = '<strong></strong><div class="acc-azioni"><button class="btn btn-ghost" data-sessione="modifica">Modifica profilo</button><button class="btn btn-ghost" data-sessione="backup">Esporta dati</button><button class="btn btn-ghost" data-sessione="esci">Esci</button></div>';
  document.querySelectorAll('[data-sessione]').forEach(btn => btn.onclick = () => {
    apri(false);
    if (btn.dataset.sessione === 'esci') return esci();
    if (!attivo) return;
    if (btn.dataset.sessione === 'backup') return esporta(Store.stato());
    Profilo.apri(Store.profilo(), p => {
      Store.salvaProfilo(p);
      document.dispatchEvent(new Event('cineteca:aggiornato'));
    }, () => {});
  });

  form.onsubmit = async e => {
    e.preventDefault();
    const bottone = form.querySelector('button');
    bottone.disabled = true;
    try {
      const {error} = await sb.auth.signInWithOtp({email:el('email-invito').value.trim(),
        options:{shouldCreateUser:false,emailRedirectTo:url}});
      if (error?.status === 429) messaggio.textContent = 'Attendi un minuto prima di richiedere un altro link.';
      else if (error && (!error.status || error.status >= 500)) throw error;
      else if (installata && !error) attendiCodice();
      else messaggio.textContent = 'Se il tuo indirizzo è abilitato, riceverai un link. Aprilo nello stesso browser da cui lo hai richiesto.';
    } catch { messaggio.textContent = 'Invio non riuscito. Controlla la connessione e riprova.'; }
    finally { bottone.disabled = false; }
  };
  el('nuovo-link').onclick = () => {
    conferma.reset();
    conferma.hidden = true;
    form.hidden = false;
    messaggio.textContent = 'Richiedi un nuovo link da questa app.';
  };
  conferma.onsubmit = async e => {
    e.preventDefault();
    const valore = el('codice-app').value.trim();
    if (!valido(valore)) {
      messaggio.textContent = 'Incolla il codice copiato da Safari, senza il link dell’email.';
      return;
    }
    const pulsante = conferma.querySelector('button');
    pulsante.disabled = true;
    try {
      const {error} = await sb.auth.exchangeCodeForSession(valore);
      if (error) throw error;
      conferma.reset();
    } catch {
      messaggio.textContent = 'Codice scaduto o non valido per questa app. Richiedi un nuovo link.';
    } finally { pulsante.disabled = false; }
  };
  async function entra(id) {
    conferma.hidden = true;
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
  const callback = location.search.includes('code=') || location.hash.includes('error');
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
      if (installata && !callback && haVerifica()) return attendiCodice();
      form.hidden = false;
      messaggio.textContent = callback ? 'Link non valido o scaduto. Richiedine uno nuovo in questo browser.' :
        'Solo su invito. Inserisci la tua email per ricevere un link personale, senza password.';
      return;
    }
    // Supabase rilascia il lock di autenticazione al termine del callback.
    uid = nuovo;
    setTimeout(() => {
      if (uid === nuovo) entra(nuovo).catch(() => ferma('Impossibile verificare il profilo. Controlla la rete o contatta chi ti ha invitato.'));
    }, 0);
  });
})();
