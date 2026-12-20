/* ══════════════════════════════════════════════════════════
   aggiorna.js — portare l'app all'ultima versione

   Sull'iPhone, aperta dalla Home, l'app non ha il "tira giù per
   ricaricare" di Safari. Qui ci sono tre strade:
   · tirare giù dalla cima della pagina e lasciare;
   · il pulsante "Aggiorna app" nel riquadro Account;
   · un avviso discreto quando sul sito c'è una versione nuova.
   Il service worker installa la shell completa prima del cambio.
   ══════════════════════════════════════════════════════════ */
const Aggiorna = (() => {
  const SOGLIA = 80;
  const versione = () => document.querySelector('script[src*="js/app.js?v="]')?.src.match(/v=(\d+)/)?.[1] || '';

  let aggiornando = false;
  function reset() {
    y0 = null;
    dy = 0;
    spia.classList.remove('is-attiva', 'is-pronta', 'is-gira');
    spia.style.transform = '';
  }

  function attendi(worker, stati) {
    return new Promise((resolve, reject) => {
      function verifica() {
        if (worker.state === 'redundant') reject(new Error('Installazione fallita'));
        else if (stati.includes(worker.state)) resolve();
        else return;
        worker.removeEventListener('statechange', verifica);
      }
      worker.addEventListener('statechange', verifica);
      verifica();
    });
  }

  async function ora() {
    if (aggiornando) return;
    reset();
    const avverti = () => Avviso.mostra('Attendi la sincronizzazione prima di aggiornare.');
    if (!window.puoAggiornare?.()) return avverti();
    aggiornando = true;
    spia.classList.add('is-attiva', 'is-gira');
    spia.style.transform = `translate(-50%, ${SOGLIA / 2}px)`;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
      const worker = reg?.installing || reg?.waiting;
      if (worker) {
        await attendi(worker, ['installed','activating','activated']);
        if (!window.puoAggiornare()) return avverti();
        if (worker.state === 'installed') worker.postMessage('ATTIVA');
        await attendi(worker, ['activated']);
      }
      if (!window.puoAggiornare()) return avverti();
      location.reload();
    } catch {
      Avviso.mostra('Aggiornamento non riuscito. Riprova più tardi.');
    } finally {
      aggiornando = false;
      reset();
    }
  }

  /* ── la spia che scende col dito ─────────────────────── */
  const spia = document.createElement('div');
  spia.className = 'aggiorna-spia';
  spia.setAttribute('aria-hidden', 'true');
  spia.innerHTML = '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg>';
  document.body.append(spia);

  let x0 = 0, y0 = null, dy = 0;
  const bloccato = t => t.closest('dialog, .sheet, input, textarea, select, .st-fila, [data-scorre], [data-no-aggiorna]')
    || document.querySelector('dialog[open]') || document.body.classList.contains('no-scroll');

  addEventListener('touchstart', e => {
    if (aggiornando) return;
    reset();
    x0 = e.touches[0]?.clientX;
    y0 = scrollY <= 0 && e.touches.length === 1 && !bloccato(e.target) ? e.touches[0].clientY : null;
    dy = 0;
  }, { passive: true });

  addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    const dx = Math.abs(e.touches[0].clientX - x0);
    if (scrollY > 0 || e.touches.length !== 1 || (dx > 10 && dx * 1.5 >= dy)) return reset();
    const tirato = Math.min(dy * 0.5, SOGLIA);
    spia.classList.toggle('is-attiva', tirato > 8);
    spia.classList.toggle('is-pronta', tirato >= SOGLIA * 0.75);
    spia.style.transform = `translate(-50%, ${tirato}px) rotate(${tirato * 3}deg)`;
  }, { passive: true });

  addEventListener('touchcancel', () => { if (!aggiornando) reset(); });
  addEventListener('touchend', () => {
    if (y0 == null) return;
    const pronto = Math.min(dy * 0.5, SOGLIA) >= SOGLIA * 0.75;
    y0 = null; dy = 0;
    if (pronto) return ora();
    spia.classList.remove('is-attiva', 'is-pronta');
    spia.style.transform = '';
  });

  /* ── pulsante nel riquadro Account ───────────────────── */
  document.addEventListener('click', e => {
    if (e.target.closest('[data-aggiorna-app]')) ora();
  });

  /* ── avviso quando sul sito c'è una versione nuova ───── */
  let avvisato = false;
  async function controlla() {
    if (avvisato || !navigator.onLine) return;
    try {
      const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
      const nuova = html.match(/js\/app\.js\?v=(\d+)/)?.[1];
      if (nuova && versione() && nuova > versione()) {
        avvisato = true;
        Avviso.mostra('C’è una versione nuova dell’app', 'Aggiorna', ora, 12);
      }
    } catch { /* offline */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) controlla(); });
  setTimeout(controlla, 8000);

  return { ora, versione };
})();
