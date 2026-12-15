# Attivare i due profili di Cineteca

La migrazione interessa soltanto il progetto Supabase che contiene `public.cineteca_states`. Serve il ruolo amministratore nel pannello del progetto. Le credenziali amministrative non devono passare attraverso il sito, il repository o la chat.

## Prima della pubblicazione

1. **Verifica il progetto.** Confronta il riferimento nell'URL di Supabase con quello in `js/cloud-config.js`. In **Authentication → Users** individua il titolare già registrato con email confermata e copia il suo **User UID**. Controlla che la sua riga in `cineteca_states` sia quella corretta. Non usare l'UID del primo utente trovato senza verificare.
2. **Salva una copia.** Prima del passaggio, sincronizza la vecchia app sui dispositivi che contengono i dati del titolare, annota i conteggi, esporta la riga del titolare in un archivio privato e chiudi le vecchie schede. Conserva anche le modifiche locali se qualche dispositivo è rimasto offline. Il server può copiare solo ciò che ha ricevuto. Mantieni i dati di Safari fino a verifica completata.
3. **Configura il rientro.** In **Authentication → URL Configuration** autorizza soltanto gli indirizzi HTTPS effettivamente usati per il rientro di Cineteca, incluso il percorso del sito. Evita wildcard sui domini condivisi. Imposta il sito predefinito solo se il progetto è dedicato. Abilita il provider email e verifica il modello Magic Link e la consegna SMTP. Il servizio email predefinito di Supabase può limitare i destinatari ai membri del team. Per utenti esterni configura un provider SMTP adeguato.
4. **Inviti.** In un progetto dedicato disabilita la registrazione autonoma e le sessioni anonime. Nei progetti condivisi le impostazioni Auth sono globali, quindi verifica prima gli effetti sulle altre app. Il registro dei due posti è sempre applicato dal database, a prescindere dalle impostazioni di registrazione. Per partire con il solo titolare lascia vuoto il posto dell'invitato e aggiungilo dopo i controlli.
5. **Verifica la privacy dei contenuti statici.** Il login protegge le righe private. Il codice, i dati statici, le copie nella cronologia Git e gli eventuali vecchi URL pubblici richiedono una verifica separata. Il passaggio alla V2 non ritira copie già distribuite.

## Generare la migrazione sul computer fidato

Se hai già ricevuto il file privato `attiva-cineteca.sql`, non serve rigenerarlo. Altrimenti, dalla radice del checkout completo, sostituisci `COMMIT_V1` con l'hash del catalogo immediatamente precedente alla conversione.

```bash
node tools/migra.mjs COMMIT_V1
```

Il comando legge con Git il vecchio `data/movies.json` e genera nella directory temporanea un file privato contenente gli ID con la lista originaria e il flag di revisione. Rifiuta un catalogo neutro, ID duplicati e file di destinazione già esistenti. Non pubblicare né allegare il risultato a una pull request. Non eseguire il modello `supabase/cineteca.sql` senza aver generato il file.

## Passaggio alla V2

Esegui questo passaggio solo quando la nuova app è pronta per la pubblicazione. Il vecchio client smetterà di sincronizzare.

1. Nel progetto corretto apri **SQL Editor → New query**. Incolla il contenuto del file generato in una query privata.
2. Sostituisci `UID_TITOLARE` con lo UUID verificato, lasciando gli apici. Per un primo avvio riservato al titolare cancella solo la parola `UID_INVITATO` lasciando due apici consecutivi. Se il secondo account esiste già e hai verificato l'identità, puoi usare il suo UUID al posto del segnaposto.
3. Ricontrolla i ruoli e premi **Run** una sola volta per l'intera transazione. Una configurazione incoerente interrompe il passaggio. La procedura blocca l'accesso diretto dei vecchi client a `cineteca_states`, lascia intatte le righe e copia solo quella del titolare in `cineteca_profili`. Non sovrascrive i profili V2 esistenti. Se la vecchia tabella era vuota, è essenziale recuperare anche il salvataggio locale del titolare.
4. In **Table Editor** verifica che il numero di posti corrisponda alla scelta e che la copia del titolare sia presente se esisteva in V1. Pubblica la V2 e verifica sul dispositivo del titolare lo storico, le liste e i conteggi prima di invitare altri. Conserva il backup in un luogo privato.
5. **Aggiungi il secondo utente** da **Authentication → Users → Invite user** soltanto quando vuoi inviare l'invito reale. Dopo aver verificato il suo UID, esegui questa query in SQL Editor sostituendo il segnaposto. La conferma dell'email è necessaria per l'accesso.

```sql
insert into cineteca_privato.accessi (ruolo, user_id)
values ('invitato', 'UID_INVITATO'::uuid);
```

La quota è un posto per ruolo e ogni UID può occupare un solo posto. L'invitato inizia con libreria vuota. Nessuna tabella pubblica espone una lista di indirizzi. L'autorizzazione è legata all'identità Supabase, quindi non cambia in automatico al cambio dell'email dello stesso account.

## Controlli e revoca

- `public.cineteca_accesso()` usa l'UID autenticato. Per un utente confermato e autorizzato restituisce `{user_id, ruolo, base}`. La base è vuota per l'invitato. Per un account estraneo restituisce `null`. Il ruolo anonimo non ha il permesso di chiamarla. L'SQL Editor da amministratore non simula un JWT dell'app.
- Ogni utente ammesso può leggere, inserire e aggiornare soltanto la propria riga. L'orario della versione è stabilito dal server. Non sono concesse cancellazioni via app.
- Per sospendere l'invitato senza cancellarne i progressi rimuovi il suo posto dal registro privato con `delete from cineteca_privato.accessi where ruolo = 'invitato';`. I prossimi accessi server saranno bloccati, anche utilizzando una sessione esistente. Una copia offline già salvata sul dispositivo non si cancella da remoto. Non rieseguire la migrazione con lo stesso UID dopo la revoca.
- Per una verifica isolata, senza account reali, copia `supabase/verifica-locale.mjs` e `supabase/cineteca.sql` in una cartella temporanea vuota, installa lì `npm install --ignore-scripts @electric-sql/pglite@0.6.3` ed esegui `node verifica-locale.mjs`. Il test usa PostgreSQL in memoria, ruoli e dati fittizi. Non verifica la consegna delle email né la configurazione reale di Supabase.
