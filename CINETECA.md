# Cineteca · funzioni e automazioni

La procedura per la redazione è in [CLAUDE.md](CLAUDE.md).

## Cosa fa già GitHub Actions

Gli orari dei cron sono in UTC e possono slittare. Sono indipendenti dai due passaggi editoriali.

| Workflow | Frequenza prevista | Compito |
|---|---|---|
| `aggiorna.yml` | 05:00 e 06:00 UTC, con controllo giornaliero | Catalogo TMDB e OMDb, eventuale lettura della libreria, notizie, offerte italiane, schede, scoperte e date da verificare. |
| `rassegna.yml` | 09:37, 15:37, 21:37 UTC e push delle risposte | Applica i testi, aggiorna notizie, trailer, scoperte e code. Gli elementi scaduti vengono filtrati anche nella PWA. |
| `programmazione.yml` | 05:05, 11:05, 17:05, 22:05, 23:05 UTC | Legge gli orari MYmovies delle quattro sale e mantiene lo storico. Se un cartellone è illeggibile, conserva l'ultimo insieme valido. |
| `uscite.yml` | 04:35 UTC e modifiche a `tools/uscite.py` | Cerca le prossime uscite italiane a 60 giorni e i titoli delle sale e delle notizie. Verifica TMDB e cerca riscontro nel calendario MYmovies. |

Non chiamare di nuovo le API per aggiornare in blocco questi dati. Le code e i cataloghi sono generati dai workflow. Il bot gestisce anche la pulizia delle risposte obsolete. I due passaggi editoriali non cambiano la frequenza dei controlli automatici.

## Regole dell'app da preservare

- **Al cinema** mostra prima i film delle sale, poi la timeline delle uscite. Le sale sono UCI Bicocca, The Space Vimercate, Notorious Merlata e Notorious Sesto San Giovanni. Conta il calendario di Roma. Nessuna scadenza fissa di 70 giorni. A mezzanotte i titoli dell'ultimo cartellone restano con “Orari in attesa”. Quando il nuovo cartellone valido non li riporta, i film non visti scelti per il cinema compaiono sul divano. Possono rientrare se riprogrammati. L'ultima occasione è una stima quando si passa da almeno due sale negli ultimi sette giorni a una sola. Gli avvisi sono interni all'app.
- **Scopri** esclude i titoli già presenti e quelli scartati. Mostra prima le sale, poi le uscite. Distingui i paesi di produzione dalla data italiana. Non duplicare un titolo per una riedizione. La ricerca riguarda il catalogo disponibile, non tutta TMDB in tempo reale.
- **Sul divano** ordina per uscita decrescente. Categorie e filtri per servizio, loghi, prezzi di noleggio in euro e confronto nei dettagli. La soglia di convenienza è 0,99 €. Mostra “Ancora non disponibile” solo per una verifica valida senza offerte. Dopo 48 ore o senza dati mostra “Da verificare”. Le disponibilità italiane non indicano quali abbonamenti possiede l'utente.
- **Per te** usa preferenze, affinità e suggerimenti. **Notizie** consente di aggiungere film identificati. **Statistiche** contiene Visti, analisi e Film esclusi con riammissione.
- **Stato personale**. Visto è manuale. Conserva voti, note, preferiti, liste, aggiunte e scarti. Il LED sotto Cineteca apre stato e accesso. “Solo locale” indica che manca una sessione attiva in quel browser. Supabase sincronizza tra dispositivi collegati allo stesso account. La routine non deve accedere alle credenziali o modificare la tabella `cineteca_states`. Se manca l'export facoltativo `data/libreria-mia.json`, non presumere di conoscere tutte le scelte personali. Non pubblicare segreti, note, email o token.

## Solo per aggiunte esplicitamente richieste fuori routine

Verifica duplicati in `lista.json`, `seed.json`, `movies.json` e nell'eventuale export personale. Usa `tmdbId`, titolo originale, regista, anno e cast. Per omonimi irrisolti chiedi chiarimento. Verifica la data TMDB per IT, tipo 3, con una fonte italiana. Una première o una data USA non confermano l'uscita italiana. Indica date provvisorie o assenti. Quando è richiesto un inserimento nel catalogo di base, aggiorna la lista richiesta in `data/lista.json` e lancia in ordine `node tools/importa.mjs`, `node tools/enrich.mjs`, `node tools/date-da-controllare.mjs`. Non usare questo percorso per simulare una modifica personale. Segnala titolo, lista, data, regista ed esito del push.

Per modifiche al codice usa un ramo dedicato e una PR. Esegui `node --test` e `python3 -m unittest discover -s test`. Per gli asset della PWA aggiorna `index.html` e `sw.js` tramite `node tools/versione.mjs`. Le sole risposte editoriali non richiedono un aggiornamento manuale della versione.
