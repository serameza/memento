# Import, Export und andere Apps

Bringen Sie Ihre alten Notizen mit und nehmen Sie alles wieder mit, wann immer Sie möchten.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="Die Einstellungen „Daten“" title="Einstellungen → Daten.">
</p>

## Import

Klicken Sie unter **Einstellungen → Daten** auf **Dateien auswählen**:

| Aus      | Datei                                           |
| -------- | ----------------------------------------------- |
| Evernote | `.enex`                                         |
| Notion   | Der `.zip`-Export im Markdown-Format            |
| Andere   | `.md`-Dateien (Obsidian, Bear und viele andere) |

Notizbücher, Labels, Datumsangaben und Bilder bleiben erhalten. Die Notizen kommen zu denen hinzu, die Sie schon haben.

Um eine Tabellendatei zu importieren, öffnen Sie ein Notizbuch und dann **… → CSV importieren**.

## Eine Webseite aus dem Browser speichern

**Memento Web Clipper** ist eine Erweiterung für Chrome. Sie speichert einen Artikel oder eine markierte Textstelle im Notizbuch Ihrer Wahl.

So installieren Sie sie:

1. Nehmen Sie den Ordner `memento-note/extension` aus dem Code des Projekts.
2. Öffnen Sie in Chrome `chrome://extensions` und schalten Sie den **Entwicklermodus** ein.
3. Klicken Sie auf **Entpackte Erweiterung laden** und wählen Sie den Ordner aus.

So speichern Sie eine Seite:

1. Melden Sie sich im selben Browser bei Memento an.
2. Öffnen Sie die Seite und klicken Sie auf das Memento-Symbol. Am Rand öffnet sich ein Bereich.
3. Klicken Sie beim ersten Mal auf das Zahnrad und geben Sie die Adresse Ihres Memento an.
4. Wählen Sie ein Notizbuch und dann **Diese Seite clippen**, **Auswahl clippen** oder **Nur Link speichern**.
5. Lesen Sie den Titel und den Text und klicken Sie dann auf **In Memento speichern**.

Die Notiz behält einen Link zur Originalseite.

## Export

- **Alles exportieren:** eine ZIP-Datei mit Ihren Notizen in Markdown, deren Anhängen und Ihren Brainstormings.
- **Als JSON exportieren:** eine technische Kopie, die Memento mit **JSON-Sicherung importieren** wieder einlesen kann.
- **Eine Notiz:** Menü **…** der Notiz, dann **Als Markdown exportieren** oder **Als PDF exportieren**.
- **Ein Notizbuch als Tabelle:** Menü **…** des Notizbuchs, dann **CSV exportieren**.

## Wartung

- **Index neu berechnen:** wenn die Suche nach Bedeutung manche Notizen nicht findet.
- **Defekte Verknüpfungen bereinigen:** entfernt Labels und Links, die auf gelöschte Notizen verweisen.
- **Alle Notizen löschen:** löscht alles endgültig. Exportieren Sie Ihre Notizen vorher.

## Google Calendar und Readwise

Unter **Einstellungen → Integrationen**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="Die Einstellungen „Integrationen“">
</p>

- **Google Calendar:** zeigt die Termine des Tages; **+ Notiz** bereitet für jeden eine Besprechungsnotiz vor. Der Administrator muss zuerst einen Google-Zugang für Memento einrichten: siehe [Administration](./administration.md).
- **Readwise:** Fügen Sie Ihren Zugriffstoken ein. Jedes Buch wird zu einer Notiz mit seinen Markierungen, in einem Notizbuch namens _Readwise_. **Jetzt synchronisieren** holt die neuen Markierungen.
