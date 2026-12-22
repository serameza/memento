# Importazione, esportazione e altre app

Importa le tue vecchie note e, quando vuoi, porta via tutto.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="Le impostazioni Dati" title="Impostazioni → Dati.">
</p>

## Importare

In **Impostazioni → Dati**, fai clic su **Scegli i file**:

| Da       | File                                        |
| -------- | ------------------------------------------- |
| Evernote | `.enex`                                     |
| Notion   | L'esportazione `.zip`, in formato Markdown  |
| Altri    | I file `.md` (Obsidian, Bear e molti altri) |

I quaderni, le etichette, le date e le immagini vengono mantenuti. Le note si aggiungono a quelle che hai già.

Per importare un foglio di calcolo, apri un quaderno, poi **… → Importa CSV**.

## Salvare una pagina web dal browser

**Memento Web Clipper** è un'estensione per Chrome. Conserva un articolo, o un passaggio che hai selezionato, nel quaderno che preferisci.

Per installarla:

1. Prendi la cartella `memento-note/extension` dal codice del progetto.
2. In Chrome, apri `chrome://extensions` e attiva **Modalità sviluppatore**.
3. Fai clic su **Carica estensione non pacchettizzata** e scegli la cartella.

Per conservare una pagina:

1. Accedi a Memento nello stesso browser.
2. Apri la pagina e fai clic sull'icona di Memento. Si apre un pannello di lato.
3. La prima volta, fai clic sull'ingranaggio e indica l'indirizzo del tuo Memento.
4. Scegli un quaderno, poi **Clippa questa pagina**, **Clippa selezione** o **Salva solo il collegamento**.
5. Leggi il titolo e il testo, poi fai clic su **Salva su Memento**.

La nota conserva un link alla pagina originale.

## Esportare

- **Esporta tutto:** un unico file zip con le tue note in Markdown, i loro allegati e i tuoi brainstorming.
- **Esporta in JSON:** una copia tecnica che Memento può rileggere con **Importa un backup JSON**.
- **Una nota:** menu **…** della nota, poi **Esporta come Markdown** o **Esporta come PDF**.
- **Un quaderno come tabella:** menu **…** del quaderno, poi **Esporta CSV**.

## Manutenzione

- **Ricalcola l’indice:** quando la ricerca per significato non trova alcune note.
- **Pulisci i collegamenti interrotti:** toglie le etichette e i link che puntano a note eliminate.
- **Elimina tutte le note:** cancella tutto per sempre. Prima esporta le note.

## Google Calendar e Readwise

In **Impostazioni → Integrazioni**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="Le impostazioni Integrazioni">
</p>

- **Google Calendar:** mostra gli eventi del giorno; **+ Nota** prepara una nota di riunione per ciascuno. L'amministratore deve prima dare a Memento un accesso a Google: vedi [Amministrazione](./administration.md).
- **Readwise:** incolla il tuo token di accesso. Ogni libro diventa una nota con le sue evidenziazioni, in un quaderno _Readwise_. **Sincronizza ora** importa quelle nuove.
