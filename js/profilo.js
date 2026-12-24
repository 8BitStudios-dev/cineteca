/* Le preferenze restano una bozza nel dialogo fino alla conferma finale. */
const Profilo = (() => {
  const avatar = [
    ['🍿', 'Popcorn'], ['🎬', 'Ciak'], ['👻', 'Fantasma'], ['🚀', 'Razzo'],
    ['🦖', 'Dinosauro'], ['🕶️', 'Occhiali'], ['🎭', 'Maschere'], ['🌙', 'Luna']
  ];
  const generi = [
    'Thriller', 'Horror', 'Fantascienza', 'Dramma', 'Azione', 'Avventura',
    'Commedia', 'Mistero', 'Fantasy', 'Crime', 'Romance', 'Animazione',
    'Documentario', 'Musica', 'Famiglia', 'Storia', 'Guerra', 'Western'
  ];
  const servizi = [
    'Netflix', 'Prime Video', 'Apple TV+', 'Disney+', 'HBO Max', 'NOW', 'Sky Go',
    'Paramount+', 'Timvision', 'CG TV STREAMING', 'MGM Plus Amazon Channel',
    'HBO Max Amazon Channel', 'Paramount+ Amazon Channel', 'iWonder Full Amazon channel'
  ];
  const sale = [
    ['notorious-gloria', 'Notorious Cinemas Gloria', 'Corso Vercelli'],
    ['citylife-anteo', 'Anteo', 'CityLife'],
    ['ducale', 'Ducale Multisala', 'Piazza Napoli'],
    ['ariosto', 'Ariosto spazioCinema', 'Conciliazione'],
    ['mexico', 'Cinema Mexico', 'Porta Genova'],
    ['anteo-palazzo', 'Anteo Palazzo del Cinema', 'Porta Nuova'],
    ['notorious-merlata', 'Notorious Cinemas', 'Merlata'],
    ['the-space-rozzano', 'The Space Cinema', 'Rozzano'],
    ['uci-bicocca', 'UCI Cinemas', 'Bicocca'],
    ['notorious-sesto', 'Notorious Cinemas', 'Sesto San Giovanni']
  ];

  let finestra;
  function chiudi() {
    if (!finestra) return;
    finestra.close();
    finestra.remove();
    finestra = null;
  }

  function apri(valore, salva, annulla) {
    chiudi();
    const modifica = !!valore?.nome;
    const passaggi = [
      [modifica ? 'Il tuo profilo' : 'Benvenuto in Cineteca', 'Scegli un avatar e come vuoi farti chiamare.'],
      ['Quali generi ami?', 'Scegli i tuoi preferiti oppure lascia tutto libero.'],
      ['Dove guardi i film?', 'Seleziona i tuoi abbonamenti. Puoi proseguire anche senza.'],
      ['In quali sale vai?', 'Scegli le sale da seguire. Puoi anche lasciarle tutte deselezionate.']
    ];

    const dialog = document.createElement('dialog');
    finestra = dialog;
    dialog.className = 'profilo';
    dialog.setAttribute('aria-labelledby', 'profilo-titolo');
    dialog.setAttribute('aria-describedby', 'profilo-guida');
    const spunta = '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10l4 4 8-8"/></svg>';
    // I valori interpolati provengono esclusivamente dalle costanti qui sopra.
    const opzione = (campo, id, testo) => `<label class="pr-scelta">
      <input type="checkbox" name="${campo}" value="${id}">
      <span>${testo}${spunta}</span></label>`;
    dialog.innerHTML = `
      <form class="pr-form">
        <div class="pr-testa">
          <div class="pr-riga">
            <b>Cineteca</b>
            <span class="pr-passo"></span>
            <button type="button" class="pr-esci">${modifica ? 'Annulla' : 'Esci'}</button>
          </div>
          <div class="pr-progresso" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        </div>
        <div class="pr-corpo">
          <h2 tabindex="-1" id="profilo-titolo" autofocus></h2>
          <p id="profilo-guida"></p>
          <section>
            <fieldset class="pr-avatar"><legend>Avatar</legend>
              ${avatar.map(([simbolo, nome]) => `<label>
                <input type="radio" name="avatar" value="${simbolo}" aria-label="${nome}">
                <span aria-hidden="true">${simbolo}</span></label>`).join('')}
            </fieldset>
            <div class="pr-campi">
              <label>Nome<input name="nome" required autocomplete="given-name" maxlength="40"></label>
              <label>Nickname <small>facoltativo</small><input name="nick" autocomplete="nickname" maxlength="30"></label>
            </div>
          </section>
          <section class="pr-generi" hidden>
            ${generi.map(g => opzione('generi', g, g)).join('')}
          </section>
          <section class="pr-servizi" hidden>
            ${servizi.map(s => opzione('servizi', s, Divano.logo(s, true))).join('')}
          </section>
          <section class="pr-sale" hidden>
            ${sale.map(([id, catena, sede]) => opzione('sale', id, `<b>${sede}<small>${catena}</small></b>`)).join('')}
          </section>
        </div>
        <div class="pr-azioni">
          <button type="button" class="pr-indietro">Indietro</button>
          <button type="submit" class="pr-avanti"></button>
        </div>
      </form>`;

    const form = dialog.querySelector('form');
    const nome = form.elements.nome;
    const nick = form.elements.nick;
    nome.value = valore?.nome || '';
    nick.value = valore?.nick || '';
    const simbolo = avatar.find(([v]) => v === valore?.avatar)?.[0] || avatar[0][0];
    form.querySelectorAll('input[type=radio]').forEach(i => { i.checked = i.value === simbolo; });
    form.querySelectorAll('input[type=checkbox]').forEach(i => {
      const scelte = valore?.[i.name];
      i.checked = Array.isArray(scelte) && scelte.includes(i.value);
    });

    let passo = 0;
    const titolo = form.querySelector('h2');
    const indietro = form.querySelector('.pr-indietro');
    function vai(n) {
      passo = n;
      form.querySelector('.pr-passo').textContent = `${n + 1} di ${passaggi.length}`;
      form.querySelectorAll('.pr-progresso i').forEach((el, i) => el.classList.toggle('pr-fatto', i <= n));
      form.querySelectorAll('section').forEach((el, i) => { el.hidden = i !== n; });
      titolo.textContent = passaggi[n][0];
      form.querySelector('#profilo-guida').textContent = passaggi[n][1];
      indietro.hidden = n === 0;
      form.querySelector('.pr-avanti').textContent = n < passaggi.length - 1
        ? 'Continua' : modifica ? 'Salva modifiche' : 'Entra in Cineteca';
      form.querySelector('.pr-corpo').scrollTop = 0;
      titolo.focus({ preventScroll: true });
    }

    nome.addEventListener('input', () => nome.setCustomValidity(''));
    indietro.addEventListener('click', () => vai(passo - 1));
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!nome.value.trim()) {
        vai(0);
        nome.setCustomValidity('Inserisci il tuo nome.');
        nome.reportValidity();
        return;
      }
      if (passo < passaggi.length - 1) return vai(passo + 1);
      const dati = new FormData(form);
      const profilo = {
        nome: nome.value.trim(), nick: nick.value.trim() || nome.value.trim(),
        avatar: dati.get('avatar'), generi: dati.getAll('generi'),
        servizi: dati.getAll('servizi'), sale: dati.getAll('sale')
      };
      chiudi();
      salva(profilo);
    });
    function esci(e) {
      e.preventDefault();
      chiudi();
      annulla();
    }
    form.querySelector('.pr-esci').addEventListener('click', esci);
    dialog.addEventListener('cancel', esci);
    // Le scorciatoie della libreria non devono intercettare la digitazione.
    dialog.addEventListener('keydown', e => e.stopPropagation());
    dialog.addEventListener('click', e => e.stopPropagation());
    document.body.append(dialog);
    vai(0);
    dialog.showModal();
  }
  return { apri, chiudi };
})();
