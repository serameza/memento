# Beheer

Voor wie Memento heeft geïnstalleerd: accounts, AI, e-mail.

Wie het eerste account aanmaakt, is de beheerder. Klik op je initiaal onder aan de zijbalk en kies **Beheerdersdashboard**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="Het beheerdersdashboard">
</p>

## Accounts

Onder **Gebruikers** staan de accounts. Met **Gebruiker toevoegen** maak je er een aan.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="De pagina Gebruikers">
</p>

Op elke rij staan drie knoppen: een nieuw wachtwoord geven, de persoon beheerder maken, het account verwijderen. Als je een account verwijdert, worden ook de notities ervan verwijderd.

## Registratie sluiten

Zet in **Instellingen** de optie **Openbare registratie toestaan** uit. Daarna kan alleen een beheerder nog mensen toevoegen.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="De beheerinstellingen">
</p>

## De AI kiezen

Kies in **Instellingen → AI-configuratie** een provider, een sleutel en een model voor elk gebruik:

- **Labels:** labels, titels en kleine taken.
- **Embeddings:** zoeken op betekenis en Memory Echo.
- **Chat:** de assistent en de agenten.
- **Dia's:** presentaties.

Wil je alles op je eigen computer houden, kies dan _Ollama_ of _LM Studio_. De stappen staan in de README van het project, onder _Add AI_.

Als je het Embeddings-model later wijzigt, moet iedereen op **Index opnieuw berekenen** klikken in **Instellingen → Gegevens**. Heeft het nieuwe model een andere grootte, dan toont Memento je eerst **Migreren en herindexeren**: klik daarop.

- **Fallback-provider (optioneel):** een tweede provider, die vanzelf wordt gebruikt als de eerste niet werkt.
- **AI-testpaneel openen:** stuurt een klein verzoek naar elke provider en toont het antwoord.

Met **AI-beheer** zet je functies voor iedereen aan of uit.

## Zoeken op het web

Kies in **Instellingen → Agent-tools** wat de agenten en de assistent gebruiken om op het web te zoeken: je eigen SearXNG-server, Brave Search, of allebei. Een Jina-sleutel is optioneel: die verhoogt het aantal pagina's dat agenten kunnen lezen.

## Inloggen met Google en Google Calendar

1. Maak in de Google Cloud-console een OAuth-client van het type ‘Web application’. Schakel voor de agenda ook de Google Calendar API in.
2. Geef de client deze omleidingsadressen, telkens na het adres van je Memento: `/api/auth/callback/google` en `/api/integrations/calendar/callback`.
3. Zet de ID en het geheim van de client in het bestand `.env`, in `AUTH_GOOGLE_ID` en `AUTH_GOOGLE_SECRET`, en start Memento opnieuw.

**Doorgaan met Google** verschijnt dan op de inlogpagina, en iedereen kan Google Calendar verbinden via **Instellingen → Integraties**.

## De kosten volgen

**AI-uitgaven** telt elke aanroep van een model en de prijs ervan, maand voor maand. De tekst van de notities wordt daar nooit vastgelegd. Als de prijs van een model niet bekend is, typ je die in de tabel.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="De pagina AI-uitgaven">
</p>

## E-mail

**Instellingen → E-mailconfiguratie** accepteert Resend of een SMTP-server. Zonder e-mail werkt Memento ook, maar dan kan het geen resultaten van een agent en geen link voor een nieuw wachtwoord per e-mail versturen. Is iemand zijn wachtwoord kwijt, geef dan een nieuw wachtwoord via **Gebruikers**.

## Gepubliceerde pagina's

Onder **Gepubliceerde pagina's** staat wat mensen op je server openbaar hebben gemaakt. Je kunt er een pagina offline halen. Pagina's die lezers hebben gemeld, zijn er gemarkeerd.

## Bijwerken, een back-up maken, herstellen

Dit doe je vanaf de opdrachtregel. Zie de README van het project.
