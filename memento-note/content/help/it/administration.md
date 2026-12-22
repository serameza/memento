# Amministrazione

Per chi ha installato Memento: account, IA, email.

Il primo account creato è quello dell'amministratore. Fai clic sulla tua iniziale in fondo alla barra laterale, poi su **Dashboard amministratore**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="La dashboard di amministrazione">
</p>

## Account

**Utenti** elenca gli account. **Aggiungi utente** ne crea uno.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="La pagina Utenti">
</p>

Su ogni riga, tre pulsanti: assegnare una nuova password, rendere la persona amministratore, eliminare l'account. Se elimini un account, elimini anche le sue note.

## Chiudere le registrazioni

In **Impostazioni**, disattiva **Consenti registrazione pubblica**. A quel punto solo un amministratore può aggiungere persone.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="Le impostazioni di amministrazione">
</p>

## Scegliere l'IA

In **Impostazioni → Configurazione IA**, scegli un provider, una chiave e un modello per ogni uso:

- **Etichette:** etichette, titoli e piccole attività.
- **Embedding:** ricerca per significato e Memory Echo.
- **Chat:** l'assistente e gli agenti.
- **Diapositive:** le presentazioni.

Per tenere tutto sul tuo computer, scegli _Ollama_ o _LM Studio_. I passaggi sono nel README del progetto, sotto _Add AI_.

Se in seguito cambi il modello di Embedding, ogni persona deve fare clic su **Ricalcola l’indice** in **Impostazioni → Dati**. Quando il nuovo modello ha una dimensione diversa, Memento ti mostra prima **Migra e re-indicizza**: fai clic su questo pulsante.

- **Provider di riserva (opzionale):** un secondo provider, usato automaticamente quando il primo dà errore.
- **Apri pannello test IA:** invia una piccola richiesta a ogni provider e mostra la sua risposta.

**Gestione IA** attiva o disattiva le funzioni per tutti.

## Ricerca web

In **Impostazioni → Strumenti Agente**, scegli che cosa usano gli agenti e l'assistente per cercare sul web: il tuo server SearXNG, Brave Search o entrambi. Una chiave Jina è facoltativa: aumenta il numero di pagine che gli agenti possono leggere.

## Accesso con Google e Google Calendar

1. Nella console Google Cloud, crea un client OAuth di tipo «Applicazione web». Per il calendario, attiva anche la Google Calendar API.
2. Assegnagli questi indirizzi di reindirizzamento, da scrivere dopo l'indirizzo del tuo Memento: `/api/auth/callback/google` e `/api/integrations/calendar/callback`.
3. Scrivi il suo identificativo e il suo segreto nel file `.env`, in `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET`, poi riavvia Memento.

**Continua con Google** appare allora nella pagina di accesso, e le persone possono collegare Google Calendar da **Impostazioni → Integrazioni**.

## Seguire i costi

**Spesa IA** conta ogni chiamata a un modello e il suo prezzo, mese per mese. Il testo delle note non viene mai registrato lì. Quando il prezzo di un modello non è noto, scrivilo nella tabella.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="La pagina Spesa IA">
</p>

## Email

**Impostazioni → Configurazione Email** accetta Resend o un server SMTP. Senza, Memento funziona, ma non può inviare per email i risultati di un agente o un link per reimpostare una password. Per una password persa, assegnane una nuova da **Utenti**.

## Pagine pubblicate

**Pagine pubblicate** elenca ciò che le persone hanno reso pubblico sul tuo server e ti permette di mettere una pagina offline. Le pagine segnalate dai lettori sono contrassegnate lì.

## Aggiornare, salvare, ripristinare

Queste operazioni si fanno dalla riga di comando. Vedi il README del progetto.
