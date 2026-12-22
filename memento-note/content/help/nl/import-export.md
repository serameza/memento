# Importeren, exporteren en andere apps

Haal je oude notities binnen, en vertrek met alles wanneer je maar wilt.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="De instellingen onder Gegevens" title="Instellingen → Gegevens.">
</p>

## Importeren

Klik in **Instellingen → Gegevens** op **Bestanden kiezen**:

| Van      | Bestand                                         |
| -------- | ----------------------------------------------- |
| Evernote | `.enex`                                         |
| Notion   | De export als `.zip`, in Markdown-formaat       |
| Andere   | `.md`-bestanden (Obsidian, Bear en vele andere) |

Notitieboeken, labels, datums en afbeeldingen blijven behouden. De notities komen bij de notities die je al hebt.

Wil je een spreadsheet importeren, open dan een notitieboek en kies **… → CSV importeren**.

## Een webpagina bewaren vanuit je browser

**Memento Web Clipper** is een extensie voor Chrome. Daarmee bewaar je een artikel, of een passage die je hebt geselecteerd, in het notitieboek van je keuze.

Zo installeer je de extensie:

1. Neem de map `memento-note/extension` uit de code van het project.
2. Open `chrome://extensions` in Chrome en zet **Ontwikkelaarsmodus** aan.
3. Klik op **Uitgepakte extensie laden** en kies de map.

Zo bewaar je een pagina:

1. Log in bij Memento, in dezelfde browser.
2. Open de pagina en klik op het pictogram van Memento. Aan de zijkant gaat een paneel open.
3. Klik de eerste keer op het tandwiel en geef het adres van je Memento op.
4. Kies een notitieboek en daarna **Deze pagina clippen**, **Selectie clippen** of **Alleen link opslaan**.
5. Lees de titel en de tekst en klik op **Opslaan in Memento**.

In de notitie blijft een link naar de oorspronkelijke pagina staan.

## Exporteren

- **Alles exporteren:** één zipbestand met je notities in Markdown, hun bijlagen en je brainstorms.
- **Exporteren als JSON:** een technische kopie die Memento weer kan inlezen met **JSON-back-up importeren**.
- **Eén notitie:** menu **…** van de notitie, daarna **Exporteren als Markdown** of **Exporteren als PDF**.
- **Eén notitieboek als tabel:** menu **…** van het notitieboek, daarna **CSV exporteren**.

## Onderhoud

- **Index opnieuw berekenen:** als zoeken op betekenis sommige notities niet vindt.
- **Verbroken koppelingen opruimen:** verwijdert labels en links die naar verwijderde notities verwijzen.
- **Alle notities verwijderen:** wist alles voorgoed. Exporteer eerst.

## Google Calendar en Readwise

In **Instellingen → Integraties**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="De instellingen onder Integraties">
</p>

- **Google Calendar:** toont de afspraken van de dag; **+ Notitie** maakt voor elke afspraak een vergadernotitie klaar. De beheerder moet Memento eerst toegang tot Google geven: zie [Beheer](./administration.md).
- **Readwise:** plak je toegangstoken. Elk boek wordt een notitie met de highlights uit dat boek, in een notitieboek _Readwise_. **Nu synchroniseren** haalt de nieuwe op.
