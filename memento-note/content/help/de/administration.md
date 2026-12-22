# Administration

Für die Person, die Memento installiert hat: Konten, KI, E-Mail.

Das erste Konto, das erstellt wird, ist das Administratorkonto. Klicken Sie unten in der Seitenleiste auf Ihren Anfangsbuchstaben und dann auf **Admin-Dashboard**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="Das Admin-Dashboard">
</p>

## Konten

**Benutzer** listet die Konten auf. **Benutzer hinzufügen** erstellt ein neues.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="Die Seite „Benutzer“">
</p>

In jeder Zeile stehen drei Schaltflächen: ein neues Passwort vergeben, die Person zum Administrator machen, das Konto löschen. Wenn Sie ein Konto löschen, werden auch seine Notizen gelöscht.

## Registrierung schließen

Schalten Sie unter **Einstellungen** die Option **Öffentliche Registrierung zulassen** aus. Danach kann nur noch ein Administrator Personen hinzufügen.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="Die Einstellungen der Administration">
</p>

## Die KI auswählen

Wählen Sie unter **Einstellungen → KI-Konfiguration** für jeden Einsatzzweck einen Anbieter, einen Schlüssel und ein Modell:

- **Tags:** Labels, Titel und kleine Aufgaben.
- **Embeddings:** Suche nach Bedeutung und Memory Echo.
- **Chat:** der Assistent und die Agenten.
- **Folien:** Präsentationen.

Wenn alles auf Ihrem eigenen Rechner bleiben soll, wählen Sie _Ollama_ oder _LM Studio_. Die einzelnen Schritte stehen in der README des Projekts, unter _Add AI_.

Wenn Sie das Modell für Embeddings später wechseln, muss jede Person unter **Einstellungen → Daten** auf **Index neu berechnen** klicken. Hat das neue Modell eine andere Größe, zeigt Memento Ihnen zuerst **Migrieren & Neu indizieren** an: Klicken Sie darauf.

- **Ausweich-Anbieter (optional):** ein zweiter Anbieter, der von selbst einspringt, wenn der erste ausfällt.
- **KI-Test-Panel öffnen:** sendet eine kleine Anfrage an jeden Anbieter und zeigt dessen Antwort.

**KI-Verwaltung** schaltet Funktionen für alle ein oder aus.

## Websuche

Unter **Einstellungen → Agenten-Werkzeuge** wählen Sie, womit die Agenten und der Assistent im Web suchen: mit Ihrem eigenen SearXNG-Server, mit Brave Search oder mit beiden. Ein Jina-Schlüssel ist optional: Er erhöht die Zahl der Seiten, die Agenten lesen können.

## Google-Anmeldung und Google Calendar

1. Erstellen Sie in der Google Cloud Console einen OAuth-Client vom Typ „Webanwendung“. Für den Kalender aktivieren Sie außerdem die Google Calendar API.
2. Tragen Sie dort diese Weiterleitungsadressen ein, jeweils hinter der Adresse Ihres Memento: `/api/auth/callback/google` und `/api/integrations/calendar/callback`.
3. Tragen Sie die Client-ID und den Clientschlüssel in der Datei `.env` unter `AUTH_GOOGLE_ID` und `AUTH_GOOGLE_SECRET` ein und starten Sie Memento dann neu.

Danach erscheint **Mit Google fortfahren** auf der Anmeldeseite, und alle können Google Calendar unter **Einstellungen → Integrationen** verbinden.

## Die Kosten im Blick behalten

**KI-Ausgaben** zählt jeden Aufruf eines Modells und seinen Preis, Monat für Monat. Der Text der Notizen wird dort nie gespeichert. Ist der Preis eines Modells nicht bekannt, tragen Sie ihn in die Tabelle ein.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="Die Seite „KI-Ausgaben“">
</p>

## E-Mail

Unter **Einstellungen → E-Mail-Konfiguration** können Sie Resend oder einen SMTP-Server angeben. Ohne diese Angabe funktioniert Memento, kann aber weder die Ergebnisse eines Agenten noch einen Link zum Zurücksetzen eines Passworts per E-Mail senden. Hat jemand sein Passwort vergessen, vergeben Sie unter **Benutzer** ein neues.

## Veröffentlichte Seiten

**Veröffentlichte Seiten** listet auf, was auf Ihrem Server öffentlich gemacht wurde. Sie können dort eine Seite offline nehmen. Seiten, die von Lesern gemeldet wurden, sind dort markiert.

## Aktualisieren, sichern, wiederherstellen

Das geschieht über die Kommandozeile. Siehe die README des Projekts.
