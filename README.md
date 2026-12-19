# Cineteca

Versione personale basata su [Cineteca di mike3am-dev](https://github.com/mike3am-dev/cineteca), usata con il permesso dell'autore. Le differenze principali sono le sale seguite (zona De Angeli, Milano) e un progetto Supabase dedicato.

PWA statica in JavaScript con profili privati su invito. Il sito, il codice e il catalogo comune sono pubblici. La schermata iniziale chiede solo un codice di accesso personale, una volta per dispositivo; si cambia dal menu dell'account con «Cambia codice». Supabase verifica l’identità e l’ammissione prima di caricare la libreria.

## Accesso e dati

- **Prima installazione**: lo schema è in [supabase/nuova-installazione.sql](supabase/nuova-installazione.sql), già applicato al progetto dedicato. Per gli inviti e la revoca vale [supabase/README.md](supabase/README.md).
- [Migrazione e amministrazione](supabase/README.md). Preparare il database prima della pubblicazione. Conservare una copia privata dei dati precedenti. Il passaggio non cancella vecchie revisioni Git o copie già scaricate.
- Il titolare recupera la libreria precedente e può unire la copia locale. Il secondo profilo parte vuoto. Le scelte personali si fanno nell’app. Per modificare il profilo, esportare i dati o uscire aprire Per te.
- L’avvio richiede rete. In una sessione aperta si può continuare offline. Il browser conserva una copia per account anche dopo l’uscita. Su dispositivi condivisi usare profili browser separati. Le applicazioni sulla stessa origine web condividono l’accesso alla memoria del browser.
- La sincronizzazione conserva la modifica più recente per film e per profilo, con controllo della versione sul server. Controllare il LED prima di cambiare dispositivo.

## Sviluppo

Usare Node 22 e Python 3. Avviare con `python3 -m http.server 8000`. Per i test usare dati fittizi e un progetto isolato. Non autorizzare indirizzi di sviluppo sul progetto reale.

Consulta [CINETECA.md](CINETECA.md) per catalogo, automazioni e test e [CLAUDE.md](CLAUDE.md) per la routine editoriale.

## Al cinema e Sul divano

Il calendario usa il fuso di Roma. A mezzanotte i film dell'ultimo cartellone
valido rimangono in Al cinema con “Orari in attesa”. Con il nuovo cartellone,
i titoli assenti già usciti e non visti compaiono in Sul divano. La scelta
originale resta intatta e torna ad avere effetto in caso di riprogrammazione.
Visto resta manuale. Vedi [funzioni e automazioni](CINETECA.md).

Il workflow Cartelloni delle sale esegue `python3 tools/programmazione.py` cinque volte al giorno. MYmovies pubblica gli orari di oggi per ciascuna sala. Se una sala non si legge conserva il suo ultimo cartellone; la pubblicazione si ferma solo se falliscono tutte.

La PWA legge `data/programmazione.json`. Il file accetta un elenco per ciascuna
sala: `notorious-gloria`, `citylife-anteo`, `ducale`, `ariosto`, `mexico`,
`anteo-palazzo`, `notorious-merlata`, `the-space-rozzano`, `uci-bicocca` e
`notorious-sesto`. L'elenco si modifica in `tools/programmazione.py`,
`js/programmazione.js` e `js/profilo.js`. Ogni voce contiene il `titolo` in cartellone e `finoAl`, la
data ISO dell'ultima proiezione pubblicata. Per esempio:

```json
{ "sale": { "uci-bicocca": [{ "titolo": "Titolo di esempio", "finoAl": "2027-01-10" }] } }
```

Senza una programmazione disponibile, Cinema mostra le prossime uscite.
I test con `node --test` coprono il cambio di lista e la conservazione dello stato.

## Scorciatoie

- `/` — vai alla ricerca
- `Esc` — chiudi la scheda film
- il nome di una persona, ovunque compaia, porta ai suoi film in libreria
