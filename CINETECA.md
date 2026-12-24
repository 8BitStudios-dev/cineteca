# Cineteca · funzioni e automazioni

La procedura per la redazione è in [CLAUDE.md](CLAUDE.md).

## Cosa fa già GitHub Actions

Gli orari dei cron sono in UTC e possono slittare. Sono indipendenti dai due passaggi editoriali.

| Workflow | Frequenza prevista | Compito |
|---|---|---|
| `aggiorna.yml` | 05:00 e 06:00 UTC, con controllo giornaliero | Catalogo TMDB e OMDb, eventuale lettura della libreria, notizie, offerte italiane, schede, scoperte e date da verificare. |
| `aggiorna.yml` (stesso run) | giornaliera | `tools/classici.mjs` prepara il mazzo dello swipe in `data/classici.json` (circa 3.300 film dal 1980, ordinati per voti TMDB, con voti OMDb aggiunti a lotti di 650 al giorno). `tools/streaming.mjs` fotografa gli abbonamenti italiani e registra in `data/streaming.json` il giorno di arrivo di ogni film. |
| `rassegna.yml` | 09:37, 15:37, 21:37 UTC e push delle risposte | Applica i testi, aggiorna notizie, trailer, scoperte e code. Gli elementi scaduti vengono filtrati anche nella PWA. |
| `programmazione.yml` | 05:05, 11:05, 17:05, 22:05, 23:05 UTC | Legge gli orari MYmovies di dieci sale tra De Angeli, centro e cintura (Merlata, Rozzano, Bicocca, Sesto) e mantiene lo storico. Se una sala è illeggibile conserva il suo ultimo cartellone; si ferma solo se falliscono tutte. |
| `uscite.yml` | 04:35 UTC e modifiche a `tools/uscite.py` | Cerca le prossime uscite italiane a 60 giorni e i titoli delle sale e delle notizie. Verifica TMDB e cerca riscontro nel calendario MYmovies. |

Per le uscite annunciate che mancano su TMDB, inserire in `data/annunci.json` una scheda con ID TMDB, titolo italiano, data ISO e link alla fonte. Il raccoglitore integra solo la finestra dei 60 giorni e conserva eventuali date future diverse di TMDB. Rimuovere gli annunci superati o annullati.

Non chiamare di nuovo le API per aggiornare in blocco questi dati. Le code e i cataloghi sono generati dai workflow. Il bot gestisce anche la pulizia delle risposte obsolete. I due passaggi editoriali non cambiano la frequenza dei controlli automatici.

## Regole dell'app da preservare

- **Al cinema** mostra prima i film delle sale, poi la timeline delle uscite. Le sale, in ordine di distanza da piazzale De Angeli, sono Notorious Gloria, Anteo CityLife, Ducale, Ariosto, Mexico, Anteo Palazzo del Cinema, Notorious Merlata, The Space Rozzano, UCI Bicocca e Notorious Sesto San Giovanni. Ogni profilo sceglie quali seguire. Conta il calendario di Roma. Nessuna scadenza fissa di 70 giorni. A mezzanotte i titoli dell'ultimo cartellone restano con “Orari in attesa”. Quando il nuovo cartellone valido non li riporta, i film non visti scelti per il cinema compaiono sul divano. Possono rientrare se riprogrammati. L'ultima occasione è una stima quando si passa da almeno due sale negli ultimi sette giorni a una sola. Gli avvisi sono interni all'app. Sotto ogni card e nella scheda compaiono le sale (tra quelle scelte) dove il film è in cartellone oggi, oppure quelle dell'ultima verifica mentre gli orari sono in attesa. Ogni nome apre la pagina della sala su MyMovies con orari e biglietti. Le sale raggiungibili a piedi da De Angeli entro mezz'ora (Anteo CityLife, Gloria, Ducale, Ariosto, Mexico) vengono prima, in evidenza e con 🚶.
- **Scopri** esclude i titoli già presenti e quelli scartati. Mostra prima le sale, poi le uscite. Distingui i paesi di produzione dalla data italiana. Non duplicare un titolo per una riedizione. La ricerca mostra prima il catalogo e poi, sotto **Su TMDB**, tutti i film del database: un tocco scarica la scheda completa e la aggiunge alla lista. Passa dalla funzione Supabase `tmdb` (`supabase/functions/tmdb`), che tiene la chiave nel segreto `TMDB_KEY` e risponde solo a chi ha accesso. Le card di Scopri e Per te mostrano generi, trama breve e trailer: se il film non ne ha uno salvato, al tocco la funzione `tmdb` cerca quello ufficiale (prima italiano, poi inglese) e solo in mancanza apre una ricerca YouTube. **Ordina** offre data di uscita, titolo, voti (media di Rotten Tomatoes, Metacritic, IMDb e TMDB sulla scala 0–100, contando solo quelli disponibili), durata e aggiunta recente.
- Il **mazzo di L'hai visto?** prende i film più votati su TMDB dal 1980 e ci intercala, uno dopo ogni sei del mazzo principale, i film di produzione italiana più votati (`with_origin_country=IT`, fino a 300), altrimenti quasi assenti.
- Un film già visto torna **Sul divano** con il pulsante verde «+ divano» (solo icona, `F.bottoneDivano`): sulle schede dei film visti, nella scheda del film, nel mazzo di L'hai visto? prima di scorrere a destra, nella ricerca TMDB e in Serata con Pia. Lo stesso pulsante sostituisce ovunque «+ Sul divano» e «+ Divano» (streaming, prossimo film, uscite, notizie, ricerca TMDB, Serata con Pia, scheda): su un film non visto lo aggiunge o lo sposta in Da vedere a casa. «+ Al cinema» resta scritto.
- **I tuoi gusti** (in Per te, `js/gusti.js`) è un ritratto in prosa (generi, severità, critica, decennio, registi, eccezioni, paesi, durata), il confronto con la critica ridotto ai cinque film più sopra e ai cinque più sotto, e statistiche brevi: decennio, genere sottovalutato e deludente, bastian contrario, perle nascoste, regista, attori portafortuna e iella, durata ideale, ore viste, stelle, nicchia, temi, anno d'oro, affinità con Pia, coraggio e prossimo traguardo. Tutto si calcola nel browser.
- **Fino a quando è in sala** distingue gli orari confermati per oggi dal cartellone non aggiornato. Il mercoledì chiude la settimana di programmazione e non garantisce la permanenza. Con zero sale o storico vecchio non si stimano le presenze. Il promemoria usa l’ora italiana, rifiuta date passate o inesistenti e genera un evento ICS in UTC con identificatore univoco e due avvisi (un giorno e tre ore prima). L’app Calendario decide come importarli.
- **Aggiornare l’app** richiede una copia locale valida e la conferma della sincronizzazione. Vale per il pulsante Account, l’avviso di nuova versione e il gesto verticale. Il service worker prepara insieme HTML, script e stili versionati. Se manca un file mantiene la versione precedente. I dati pubblici si aggiornano dalla rete con ripiego sulla cache. A freddo l’accesso al profilo richiede ancora la verifica online di Supabase.
- **Annulla** ripristina lo stato del film precedente all’aggiunta e, in Serata con Pia, il voto precedente di Pia. La revisione di sincronizzazione avanza anche per un annullamento. Un film da rivedere compare Sul divano senza perdere la lista di origine. Anche uno swipe isolato viene sincronizzato.
- **Sul divano** ordina per uscita decrescente. Categorie e filtri per servizio, loghi, prezzi di noleggio in euro e confronto nei dettagli. La soglia di convenienza è 0,99 €. Mostra “Ancora non disponibile” solo per una verifica valida senza offerte. Dopo 48 ore o senza dati mostra “Da verificare”. Le disponibilità italiane non indicano quali abbonamenti possiede l'utente.
- **Swipe sul divano** (`js/swipe.js`). Destra aggiunge il film ai visti con le stelle scelte; sinistra lo toglie dal mazzo senza segnale negativo, quindi resta consigliabile. L'esito sta in `state.swipe` e si sincronizza per data. I voti alimentano `Consiglia`, che ordina anche streaming e recuperi tramite `Consiglia.perGusto`.
- **Nuovi in streaming** (`js/streaming.js`) in Scopri: arrivi degli ultimi 45 giorni, prima i servizi del profilo, poi l'affinità. Nei primi giorni le date sono stimate e si mostrano i film dell'ultimo anno.
- **Serata con Pia** (in Sul divano) è un questionario di otto domande su serata, tempo, umore, finale, peso emotivo, rischio, ritmo e su chi sceglie. I gusti di Pia partono già impostati in `js/coppia.js` (modificabili da "Gusti di Pia", che li salva nel profilo) e pesano la classifica senza escludere nulla. Musical e film demenziali hanno una penalità forte. Tutte le domande tranne "Chi sceglie stasera?" accettano più risposte, e le spinte di più scelte si fanno la media. Un film già visto si rimette Sul divano con "Voglio rivederlo": la lista mostra anche i film visti segnati da rivedere. Pia può dare le sue stelle dalla scheda di un film visto o dal pulsante Già visto del questionario: i voti stanno in `profilo.votiCoppia` e insegnano al questionario i suoi gusti reali, con un peso che cresce con il numero dei voti. I temi (tribunale, carcere, insegnamento, storia vera, musical…) vengono dalle parole chiave TMDB del mazzo (`temi` in `data/classici.json`) o dalla trama (`js/coppia.js`).
- **Per te** si apre con l'invito a **L'hai visto?** (spostato da Sul divano) e con **Il tuo prossimo film**: tre sezioni con 6 recuperi, 4 novità streaming e 2 film al cinema quando disponibili. Non mi interessa sospende il consiglio per 90 giorni. Già visto salva insieme visione e voto. Da recuperare include anche i titoli salvati Sul divano. Dopo tre visioni, `js/prossimo.js` confronta localmente i candidati con al massimo 32 film da 4 o 5 stelle, dando più peso alle visioni recenti. I massimi sono 35 punti per somiglianza, 20 per temi, generi e atmosfere, 15 per regia e cast, 10 per disponibilità, 10 per media voti e 10 per varietà nella sezione. Gli scarti incidono debolmente finché sono nei cataloghi. Le atmosfere sono dedotte dai generi. Prima di tre visioni valgono le preferenze dichiarate. **Notizie** consente di aggiungere film identificati. **Statistiche** contiene Visti, analisi e Film esclusi con riammissione.
- **Stelle**: 1 pessimo, 2 bruttino, 3 bel film, 4 lo rivedrei, 5 tra i preferiti (`F.STELLE`). Il 3 è un giudizio positivo per il consigliere.
- **Stato personale**. Visto è manuale. Ogni profilo ha liste, scarti, voti, note, preferenze e cronologia propri. Il LED indica la sincronizzazione. La gestione è documentata in [supabase/README.md](supabase/README.md).

## Aggiunte

Le aggiunte personali avvengono solo nell’app. Per ampliare il catalogo pubblico su richiesta, verifica ID, titolo, anno, regista, cast e data italiana TMDB tipo 3 con una fonte italiana. Per omonimi irrisolti chiedi chiarimento. Esegui `node tools/importa.mjs <tmdbId> "Titolo italiano"`, poi `node tools/enrich.mjs` e `node tools/date-da-controllare.mjs`. Non inserire dati personali.

Per modifiche al codice usa un ramo dedicato e una PR. Esegui `node --test` e `python3 -m unittest discover -s test`. Per gli asset della PWA aggiorna `index.html` e `sw.js` tramite `node tools/versione.mjs`. Le sole risposte editoriali non richiedono un aggiornamento manuale della versione.

## Riquadro Novità

Il riquadro rosso «Novità» (cosa è cambiato dall'ultima apertura, comprese le segnalazioni di prevendita) è stato tolto su richiesta.

## Logo e colori

L'icona (assets/icon-*.png, assets/logo-mark.png per l'intestazione) è una cinepresa che proietta un fascio di luce. I colori dell'app vengono dal logo: blu notte #091023 per lo sfondo, ciano #01E3FC come accento, magenta #DA42EF come secondo accento, giallo #FED035 per stelle e avvisi, arancio #FE713B per le urgenze. Il tema chiaro usa le stesse tinte scurite per restare leggibile. L'icona maskable per Android non è stata rifatta.

## iPhone

Sotto i 700px l'app prende lo stile di un'app iOS: barra delle sezioni da bordo a bordo con icone e etichette piccole (la sezione attiva è in ciano), intestazione traslucida, titoli, filtri e voti più compatti, schede streaming senza trama. Il prossimo film in uscita è una striscia compatta, le atmosfere di Per te sono tessere due per due e in Scopri il primo titolo è «Nuovi in streaming». La barra in alto sta su una riga sola: logo, ricerca, tema e statistiche con le sole icone. Le finestre a tutto schermo (L'hai visto?, Serata con Pia) e la scheda del film rispettano la Dynamic Island e la barra home con `env(safe-area-inset-*)`. In Sul divano i due inviti stanno affiancati e senza descrizione quando sono visibili entrambi. Per controllare i tagli in Chromium bisogna simulare i margini di sicurezza, che lì valgono zero.

## Accesso

Niente email: l'account Supabase è unico e usa l'indirizzo fittizio `accesso@cineteca.invalid` (in `js/cloud-config.js`), con il codice come password. La sessione resta salvata sul dispositivo, quindi il codice si inserisce una sola volta. Il codice si cambia dall'app (menu account → Cambia codice). L'indirizzo email precedente è conservato solo nella tabella privata `cineteca_privato.email_precedente`, non leggibile dal client, per poter tornare indietro.

### Sul divano e Notizie su iPhone

Su schermo stretto le pillole dell'offerta sono più basse, le card dei generi (Tutti, Brividi, ...) alte 64px. In Notizie i titoli delle liste sono più piccoli, i sottotitoli di sezione sono nascosti, i pulsanti "+ Sul divano" restano solo nell'apertura e l'intestazione di "Se ne parla" è più corta.

## Verifica delle regressioni

Dalla radice esegui `node --test` e `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s test`. Per l’integrazione mobile avvia `node tools/serve.mjs` sulla porta 8123. In un altro terminale dell’ambiente cloud esegui `NODE_PATH=/workspace/mobile/node_modules node tools/verifica-mobile.mjs`. Il test usa Playwright 1.56.1 e Chromium (`CHROMIUM` può indicare un altro eseguibile Chromium), un profilo sintetico e un server locale che simula anche un rilascio incompleto. Lo screenshot 440 × 956 è in `/tmp/perte.png`. Non occorrono credenziali reali.
