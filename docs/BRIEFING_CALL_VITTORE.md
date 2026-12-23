# Briefing Strategico — Videochiamata con Vittore Nicora (Gennaio 2027)

Documento di preparazione per la call di allineamento e avvio operativo dell'App Turni per le sedi di Gazzada Schianno e Varese.

---

## Scheda 30 Secondi (TL;DR)

- **Interlocutore**: Vittore Nicora (Titolare Nicora Garden — Gazzada e Varese)
- **Obiettivo Principale**: Riallineare le scelte operative e la titolarità degli account, eliminare per sempre il costo del database proponendo Cloudflare D1 a **0 €/mese senza pause**, confermare l'attivazione delle notifiche push reali su smartphone, far partire i **6 mesi di assistenza dalla data della call di gennaio 2027** (non da ottobre 2026) e chiudere con due migliorie opzionali mirate.
- **Nota interna per Davide**: Non riaprire il tema economico/consuntivo in questa call. Aprire subito con il risparmio strutturale del database a 0 €/mese e la nuova decorrenza dei 6 mesi di assistenza riporta il clima dalla tua parte in modo concreto.

---

## 1. Mossa di Apertura — Database a 0 €/mese per Sempre e Notifiche Push

### A. Proposta di punta — Migrazione Database a Cloudflare Workers + D1 (0 €/mese fissi, zero pause)
- **Cosa proponiamo**: Sostituire Supabase Free Tier con **Cloudflare Workers + D1** (stessa architettura già collaudata su altri progetti attivi).
- **Perché glielo proponiamo**:
  - A ottobre avevamo segnalato che il piano gratuito di Supabase va in pausa dopo 7 giorni di inattività e avevamo stimato **5–10 €/mese** per avere un database sempre attivo 24/7.
  - Con Cloudflare D1 quel costo ricorrente sparisce del tutto (**0 €/mese fissi**), risparmiando **60–120 € all'anno** senza alcuna scadenza promozionale.
  - Il piano gratuito di Cloudflare **non va mai in pausa per inattività** (niente più rischi di blocco dopo ferie/chiusure né job esterni di keep-alive che possono fallire) e ha margini enormi rispetto ai volumi di 25 collaboratori (5 milioni di letture al giorno e 100.000 scritture al giorno).
  - La sincronizzazione resta rapida su tutti i dispositivi e l'architettura consente di integrare le notifiche push direttamente nello stesso server, senza aggiungere servizi esterni a pagamento.
- **Come presentarlo a voce**: *"A ottobre ti avevo stimato 5–10 € al mese per tenere il database sempre acceso senza pause. Nel frattempo su altri progetti abbiamo testato Cloudflare e possiamo portarti a zero euro fissi al mese per sempre, senza pause e più veloce. Se mi dai l'ok lo spostiamo adesso prima di far entrare tutto lo staff."*

### B. In attivazione subito (già inclusa) — Notifiche Push reali su Smartphone (Web Push)
- **Cosa attiviamo**: Notifiche push vere sullo smartphone (Android e iPhone, per chi ha salvato l'app sulla schermata Home), gratuite e senza app store.
- **Perché è importante**:
  - Oggi l'app mostra solo avvisi temporanei (*toast*) visibili **unicamente se l'utente ha la pagina aperta in quel momento**.
  - Con le notifiche push, lo staff viene avvisato **anche a schermo spento** quando pubblichi i turni del mese, quando modifichi un turno già pubblicato, quando approvi o rifiuti ferie/permessi e quando un collega propone uno scambio turno.
  - La Direzione riceve subito l'avviso sullo smartphone quando arriva una richiesta ferie/permessi, una segnalazione malattia (alta priorità) o uno scambio turno già accettato tra i due colleghi in attesa della conferma finale.

---

## 2. Gestione Account Cloud (`turni.nicora@gmail.com`) e Dominio Aziendale

### A. Account Google dedicato vs email aziendale di Vittore
- **Situazione attuale**: In fase demo il database Supabase è stato registrato su un account Google creato appositamente (`turni.nicora@gmail.com`) per non farti perdere tempo con registrazioni e verifiche mentre provavi l'app.
- **Cosa decidere insieme**:
  - **Opzione 1**: Continuare a usare `turni.nicora@gmail.com` passando a te il pieno controllo dell'account (cambio password e verifica in due passaggi sul tuo telefono).
  - **Opzione 2**: Registrare il nuovo account Cloudflare direttamente con la tua email aziendale (`vittore@nicora.eu`), invitandomi poi solo come collaboratore tecnico per la gestione dell'infrastruttura.
- **Perché glielo chiediamo adesso**: Se confermi la migrazione a Cloudflare D1, conviene decidere **prima** quale email usare così facciamo la configurazione una volta sola. Inoltre, avendo l'account intestato formalmente a Nicora Garden, sei il legittimo titolare dei dati dei dipendenti (massima pulizia GDPR e nessuna commistione con altri clienti), e resti indipendente in qualsiasi momento.

### B. Sottodominio aziendale ufficiale (`turni.nicora.eu` o `turni.nicoragarden.it`)
- **Cosa chiediamo**: Collegare l'app a un indirizzo ufficiale del tipo `turni.nicora.eu` (nel primo colloquio ci avevi accennato di avere già `nicora.eu` registrato e libero) oppure `turni.nicoragarden.it`.
- **Perché glielo chiediamo**: Costa **0 €** e richiede una sola modifica DNS (`record CNAME`) da parte dell'agenzia web che gestisce il dominio. Toglie l'indirizzo tecnico `.vercel.app` e rende il link più professionale e facile da ricordare per tutti i collaboratori.

---

## 3. Sicurezza GDPR e Ripristino Password Direzione

- **Aggiornamento già fatto**: Durante il consolidamento di sicurezza di dicembre abbiamo cifrato tutte le password e i PIN con hashing `bcrypt`, bloccato l'accesso pubblico alle tabelle dei dipendenti (dati sanitari, protocolli INPS e bozze turni non pubblicate visibili solo a chi è autenticato) e **rimosso la vecchia chiave d'emergenza universale** (`NicoraMaster2026!`) dal codice e dal database.
- **Perché glielo comunichiamo**: Nei documenti inviati a ottobre quella chiave figurava ancora come attiva. Rimuoverla è una scelta di sicurezza precisa per eliminare qualsiasi backdoor nel software e proteggere i dati del personale in caso di ispezioni o incidenti.
- **Come si recupera la password se viene dimenticata**:
  - **Oggi (reset lato server)**: basta un messaggio a me e in 15 secondi azzero la password direttamente dal database e revoco le vecchie sessioni attive, così puoi rientrare subito con la password provvisoria e sceglierne una nuova.
  - **Con le email automatiche (vedi Punto 5)**: se decidiamo di attivare anche l'invio email tramite Resend, possiamo aggiungere un tasto di recupero autonomo via email su `vittore@nicora.eu` con codice temporaneo, senza dovermi nemmeno scrivere.

---

## 4. Conferme Operative sui Turni (Taratura Algoritmo sui Numeri Reali)

Quattro risposte rapide per allineare l'algoritmo e i report alla realtà quotidiana dei due negozi, prima del go-live definitivo.

### 1. Orario Continuato e Pause Pranzo
- **Stato attuale nell'app**: Per garantire apertura alle `08:30` e chiusura alle `19:30` durante l'orario continuato, il generatore scagliona i presenti su 3 fasce da 8 ore nette + 30 minuti di pausa (`08:30–17:00`, `10:00–18:30`, `11:00–19:30`).
- **Cosa confermare**:
  1. Le aperture/chiusure in continuato sono sempre `08:30–19:30` o variano in autunno/Natale (es. `09:00–19:00`)?
  2. Quali fasce orarie esatte usate per i turni dei collaboratori in continuato?
  3. Quanto dura la pausa pranzo reale (30 min, 45 min o 1h) e come coprite la Cassa durante la pausa?
- **Perché glielo chiediamo**: Oggi le fasce sono impostate in modo prudenziale. Confermarle con precisione evita **falsi allarmi rossi di scopertura** sul tabellone e assicura che il monte ore calcolato nel report CSV per il consulente paghe coincida al minuto con le presenze effettive.

### 2. Denominazione Reparto a Gazzada ("Area Tecnica" vs "Emporio")
- **Cosa confermare**: Nei PDF storici di Gazzada il reparto si chiama **Area Tecnica**, mentre nelle tabelle Excel del 7 ottobre compare come **Emporio** (come a Varese). Preferisci mantenere "Area Tecnica" su Gazzada o uniformare tutto a "Emporio"?
- **Perché glielo chiediamo**: Nel motore i due nomi sono già collegati come sinonimi, ma a schermo (tabellone, vista collaboratori, filtri e foglio Excel per le paghe) conviene avere una sola etichetta coerente per evitare dubbi a chi legge i turni.

### 3. Chiarimento Reparto Decor a Gazzada (necessità 0 vs 1)
- **Situazione emersa dai file Excel**: Nel foglio *Reparti* il Decor a Gazzada ha importanza **0** e nessun collaboratore ha competenze su Decor. Nel foglio *Necessità Personale* compare però **1 persona al giorno**. Oggi nell'app è impostato a **0**.
- **Cosa confermare**: Confermi che a Gazzada la necessità Decor è **0** (probabile refuso nel copia/incolla della tabella), oppure va coperta da 1 persona dedicata e con quale referente?
- **Perché glielo chiediamo**: A Gazzada ci sono 9 collaboratori (45 turni settimanali in totale). Se lasciamo 6 presidi fissi obbligatori tutti i giorni (42 turni vincolati su 45), l'algoritmo segnala scoperture quotidiane, azzera la flessibilità sui giorni di carico merce (giovedì/venerdì) e finisce per assegnare persone con competenza zero al Decor.

### 4. Mobilità Collaboratori tra Sedi (Fissi vs Jolly)
- **Cosa confermare**: Tutti i collaboratori lavorano esclusivamente nella propria sede, oppure ci sono 1–2 figure flessibili che all'occorrenza spostate tra Gazzada e Varese per ferie o emergenze?
- **Perché glielo chiediamo**: L'app supporta già il flag *Collaboratore Mobile (Jolly)*, che calcola correttamente il monte ore tra i due negozi ed evita sovrapposizioni. Sapere chi può ruotare permette al wizard sostituzioni e al generatore di suggerirti subito solo candidati realmente impiegabili sull'altra sede.

---

## 5. Proposte di Miglioramento Opzionali (A Tua Scelta)

Due funzioni mirate che puoi decidere di attivare subito o in un secondo momento.

### A. Notifiche Email Automatiche alla Direzione (Resend, 0 €/mese)
- **Cosa fa**: In aggiunta alle notifiche push sullo smartphone, invia un'email ordinata alla tua casella (`vittore@nicora.eu`) ogni volta che arriva una nuova richiesta ferie/permessi, una segnalazione malattia (con eventuale protocollo INPS) o uno scambio turno già confermato dai due colleghi. Il piano gratuito copre fino a 3.000 email al mese.
- **Perché glielo proponiamo**:
  - Le notifiche sul telefono servono per la reazione immediata ma si possono cancellare per sbaglio con uno swipe. L'email lascia invece una **traccia scritta, datata e ricercabile** in archivio (molto comoda quando a fine mese controlli assenze e certificati o ti confronti con lo studio paghe).
  - Inoltre, una volta collegato l'invio email, possiamo abilitare anche il **reset autonomo della password Direzione via email** così non dipendi mai da me se la dimentichi.

### B. Conferma di Lettura Turni ("Preso visione")
- **Cosa fa**: Appena pubblichi i turni di un mese, in cima al tabellone compare un indicatore pulito del tipo *"14 / 16 collaboratori hanno visualizzato Febbraio"*. Cliccandoci vedi subito chi non ha ancora aperto il piano e puoi mandargli un promemoria mirato.
- **Perché glielo proponiamo**:
  - Riduce alla radice le discussioni tipiche del lunedì (*"non avevo visto che avevano cambiato il turno"* o *"non mi sono accorto che lavoravo domenica"*).
  - Ti evita di scrivere messaggi generici nel gruppo WhatsApp solo per sollecitare due persone che non hanno ancora controllato l'app.

---

## 6. Avvio Accompagnamento e 6 Mesi di Assistenza (Decorrenza da Gennaio 2027)

- **Nuova decorrenza**: I **6 mesi di assistenza diretta, manutenzione e affinamenti operativi** non decorrono più da ottobre 2026 (data della consegna demo), ma partono **dal giorno della call di gennaio 2027** (copertura piena fino a **luglio 2027**).
- **Perché lo spostiamo in avanti**: L'operatività vera con lo staff inizia adesso, non a ottobre durante la fase di verifica. Far partire i 6 mesi da gennaio ti copre per tutta la ripartenza primaverile e l'alta stagione estiva, dandoti tutto il tempo di segnalare aggiustamenti reali sul campo mentre i ragazzi usano l'app ogni giorno.

---

## 7. La Mossa Referral (Solo in Chiusura, se il Clima è Disteso)

Da giocarsi solo alla fine della call, dopo aver chiuso bene gli accordi su Cloudflare D1, assistenza da gennaio e operatività:

> *"Vittore, ti faccio una domanda al volo ora che il sistema è a posto. Sto pensando di proporre questo strumento anche ad altri garden center o vivai che gestiscono ancora i turni su Excel o su carta. Per caso conosci 1 o 2 colleghi del giro a cui potrebbe far comodo vederlo? E se ti trovi bene quando partite, posso citare Nicora Garden come caso studio reale?"*

- **Obiettivo**: 1–2 contatti diretti (nome + telefono/email) di titolari di vivai o garden center del circuito AICG o della zona di Varese/Lombardia e conferma informale per citare Nicora Garden come caso studio.
