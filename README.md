[![Memento: the notebook that finds what you forgot. memento-note.com](docs/banner.png)](https://memento-note.com)

**English** · [Français](README.fr.md) · [فارسی](README.fa.md)

# Memento – The notebook that finds what you forgot

A notebook that searches by meaning and brings back your older notes while you write. Run it on your own
computer or use it online at **[memento-note.com](https://memento-note.com)**. Notes, flashcards and web pages,
with AI only if you want it.

[<img src="docs/try-demo.png" alt="Try the demo" height="44">](https://demo.memento-note.com)

One click, no account: example notes in a space of your own, erased after 24 hours. AI is simulated in the demo.

![A few notes in Memento](docs/home.png)

[![Buy me a coffee on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/mementonote)

## Key Capabilities

- **Finds by meaning.** Look for “trip budget” and the note called “Lisbon expenses” comes up.
- **Memory Echo.** While you write, related older notes appear beside the page.
- **Answers from your notes.** Ask a question; the answer comes with the notes it was taken from.
- **Notebooks your way.** Each one keeps its own view (list, gallery, table or kanban board), with sub-notebooks, labels and reminders.
- **Tasks in one place.** Every checkbox from your notes, with a date and a priority, as a list or a calendar.
- **A journal.** One note per day, with a calendar to open any day.
- **Remembers with you.** Flashcards made from your notes, with spaced repetition.
- **Thinks with you.** Brainstorms on a canvas, drawings, diagrams and slides.
- **Publishes.** A note or a whole notebook becomes a web page.
- **Leaves when you do.** Import from Evernote, Notion and Markdown; export everything to Markdown, attachments included.
- **Speaks 15 languages**, right-to-left ones included.

Notes, notebooks, import, export and publishing work without any AI. Add OpenAI, Mistral, OpenRouter,
DeepSeek or any OpenAI-compatible service with your own key, or run the models at home with Ollama or
LM Studio. Nothing is sent to an AI service until each person agrees to it in their settings, with one
exception: when a provider is set up, it checks the text of a page before that page is published.

The [user guide](memento-note/content/help/README.md) explains every feature with screenshots, in the same 15 languages.
It is also in the app, behind the **?** at the bottom of the sidebar.

## Quick Start

Without installing anything: [the demo](https://demo.memento-note.com), or an account on [memento-note.com](https://memento-note.com).

On your own computer, Memento runs in Docker, on Linux, on Windows and in WSL. The images are downloaded ready to
run, for PC (amd64) and ARM (arm64, such as a Raspberry Pi 4 or 5) processors: about 500 MB for Memento, plus
PostgreSQL and Redis.

**The installation on video (2 min 39 s):**

[<img src="docs/install-video.jpg" alt="Watch the installation video on YouTube" width="560">](https://youtu.be/qNw-sAuf6AA)

### Linux

You need [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin, and Git.

```bash
git clone https://github.com/serameza/memento.git memento
cd memento
./setup.sh
```

### Windows

You need [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/), started, and
[Git](https://git-scm.com/download/win). In PowerShell:

```powershell
git clone https://github.com/serameza/memento.git memento
cd memento
powershell -ExecutionPolicy Bypass -File setup.ps1
```

### WSL

Follow the Linux steps in your WSL terminal. Docker can be either Docker Desktop, with your distribution
switched on in _Settings → Resources → WSL integration_, or Docker Engine installed inside WSL. Clone into your
Linux home folder rather than under `/mnt/c`: the build is much faster there.

### Home servers and hosting panels

CasaOS, ZimaOS, Cosmos, Coolify, Dokploy, Runtipi, TrueNAS, Unraid, OpenMediaVault and Portainer: use the ready-made
files in [`deploy/`](deploy/README.md). There is nothing to clone.

### Then

Open <http://localhost:3000> and create your account. **The first account is the administrator.** Every new
account starts with a _First steps_ notebook of three short notes, in its own language.

The administrator manages the other accounts:

- _Admin → Users_: add a person, give them a new password, make them an administrator, delete an account.
- _Admin → Settings_: close sign-ups, so that only the administrator adds people.

The setup script writes a `.env` file with random secrets, downloads the images and starts everything. To use another
address or port, say so the first time:

```bash
MEMENTO_URL=https://notes.example.com APP_PORT=3000 ./setup.sh
```

```powershell
powershell -ExecutionPolicy Bypass -File setup.ps1 -Url https://notes.example.com -Port 3000
```

Put a reverse proxy with HTTPS (Caddy, nginx, Traefik) in front of it before you open it to the internet.

### Add AI

Everything is in _Admin → Settings_: choose a provider and paste a key. To keep it all on your machine:

```bash
docker compose --profile ollama up -d
docker compose exec ollama ollama pull embeddinggemma   # search by meaning
docker compose exec ollama ollama pull qwen3:4b         # answers, titles, labels
```

Then choose _Ollama_ in _Admin → Settings_, with the address `http://ollama:11434`. Vectors of up to 1536
dimensions are supported. If you change the embedding model later, each person indexes their notes
again from _Settings → Data_.

### Update

```bash
git pull
docker compose pull
docker compose up -d
```

To run your own changes: `docker compose up -d --build` (about 4 GB of free memory, 10 GB of disk and 5 to 15 minutes).

The database is saved to the `backups` volume before each migration.

### Back up and restore

These commands are the same on every system. This one writes the database to `memento.dump`:

```bash
docker compose exec postgres pg_dump -U memento -Fc -f /tmp/memento.dump memento
docker compose cp postgres:/tmp/memento.dump memento.dump
```

Uploaded files are in the `uploads` volume, and your secrets in `.env`. Keep both with the database: without
`MASTER_ENCRYPTION_KEY`, the API keys, the SMTP password and the integration tokens saved in Memento cannot be read again.

To restore:

```bash
docker compose stop app mcp
docker compose cp memento.dump postgres:/tmp/memento.dump
docker compose exec postgres pg_restore -U memento -d memento --clean --if-exists /tmp/memento.dump
docker compose start app mcp
```

### If something goes wrong

- `docker compose ps` shows what runs, and `docker compose logs app --tail 100` what the app says.
- _Port 3000 is already in use_: change `APP_PORT` and `NEXTAUTH_URL` in `.env`, then run
  `docker compose up -d` again.
- Sign-in sends you back to the sign-in page: `NEXTAUTH_URL` in `.env` must be exactly the address you type in the
  browser.
- `docker compose down` stops everything and keeps your notes. **Adding `-v` deletes them.**

## Connect Claude, Cursor or any MCP client

Memento includes an [MCP](https://modelcontextprotocol.io) server with 37 tools: search, read, write,
organise, set reminders. Create a key in _Settings → AI tools (MCP)_, then:

```bash
claude mcp add --transport http memento http://localhost:3000/mcp --header "x-api-key: YOUR_KEY"
```

A key only opens the notes of the person who created it.

## Resources

- 🌐 [Memento online](https://memento-note.com): the same Memento, hosted, updated and backed up for you.
  The free plan has unlimited notes. **Pro costs €9.90 a month** and includes the AI, with no key to manage.
- 👀 [Demo without an account](https://demo.memento-note.com)
- 🎬 [Installation video](https://youtu.be/qNw-sAuf6AA)
- 📚 [User guide](memento-note/content/help/README.md)
- 🔌 [Connect Claude, Cursor or any MCP client](#connect-claude-cursor-or-any-mcp-client)
- 💬 [Discussions](https://github.com/serameza/memento/discussions)
- 🏷️ [Releases](https://github.com/serameza/memento/releases)

## Good to know

- Live cursors in shared brainstorms need the separate realtime server (`socket-server.ts`), which the
  Compose file does not start yet. Everything else works without it.
- Without an SMTP server, forgotten passwords cannot be reset by e-mail. Give the person a new one in
  _Admin → Users_ or, for the only administrator, from the server:
  `docker compose exec app node scripts/reset-password.mjs person@example.com`
- Passwords are hashed. API keys, the SMTP password and the integration tokens are encrypted in the database, and
  the admin page never shows them again. Your notes are not encrypted: protect the server and its backups.
- To let people try Memento without an account, run a [public demo](docs/DEMO.md).

## Contributing

Bug reports, translations and code are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). For a
vulnerability, see [SECURITY.md](SECURITY.md).

Built with Next.js, PostgreSQL with pgvector, Prisma, Tiptap and Excalidraw.

## Support the project

If Memento helps you, you can [buy me a coffee](https://ko-fi.com/mementonote).

## Licence

The code of Memento is public, under the [Sustainable Use License](LICENSE):

- You can install it, use it and change it for free, at home or inside your company.
- You cannot sell it, nor offer it to other people as a paid service.
- The licence covers the code, not the Memento name and logo.

For any other use, write to contact@memento-note.com.
