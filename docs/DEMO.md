# Run a public demo

With `DEMO_MODE=true`, the sign-in page has a single button, **Try the demo**. One click opens a temporary
account with example notes, in the language of the visitor's browser or the one chosen on that page: notebooks shown as a list, a gallery or a
board, and two notes to file. The demo opens on the first gallery, where every note has a picture. Nothing is
asked of visitors, and everything they did is erased after 24 hours.

## Simulated AI

The demo never calls an AI service, whatever keys the server has. Titles, labels, filing and related notes are
imitated by [`simulated-ai.ts`](../memento-note/lib/demo/simulated-ai.ts): answers prepared for the two notes to
file, and simple rules on words for what visitors write. The demo says so where it shows them.

## What the demo leaves out

- Everything else that needs AI: no search by meaning, no assistant, no rewriting, no summaries.
- No e-mail, no publishing on the web, no API keys of the visitor's own.
- No sign-up, no other way to sign in, hence no administrator.
- Files of 2 MB at most, and 10 per account.
- 10 demos an hour from one address, and 5,000 open at the same time.

The figures are in [`mode.ts`](../memento-note/lib/demo/mode.ts).

## Pictures

The photographs in [`public/demo`](../memento-note/public/demo) come from [StockSnap](https://stocksnap.io), under
[CC0](https://creativecommons.org/publicdomain/zero/1.0/) (free for any use): [Lisbon](https://stocksnap.io/photo/city-architecture-AFJ2YJAZUK) by Sergei Gussev,
[funicular](https://stocksnap.io/photo/tramcar-streetcar-2174058CFB) and [seaside](https://stocksnap.io/photo/beach-sand-5DBDA4A300) by Skitter Photo,
[mountain lake](https://stocksnap.io/photo/mountain-lake-5IGV8IZMBT) by Aukje Leermakers, [lemon cake](https://stocksnap.io/photo/slice-cake-EQRBUSHVRN) by Foodie Girl,
[kitchen](https://stocksnap.io/photo/farmhouse-kitchen-QSX4WH8BDB) by Matt Bango and [leaf](https://stocksnap.io/photo/leaf-droplets-X3WP073JSZ) by Free Nature Stock.

The sign-in page shows what the button opens: [`public/demo/welcome`](../memento-note/public/demo/welcome) holds one
screenshot of the demo per language, for large screens and for phones. Take them again when the demo changes.

## Put it online

Use a server, or at least a copy of the project and a database, that holds nothing else. **Never turn the demo
on where people have real accounts:** they could no longer sign in.

1. Point a domain name at the server and clone the repository, as in the [README](../README.md#quick-start).
   Leave your reverse proxy off for now, and start Memento from its folder:

   ```bash
   export COMPOSE_PROJECT_NAME=memento-demo
   MEMENTO_URL=https://demo.example.com APP_PORT=127.0.0.1:3000 ./setup.sh
   ```

   `memento-demo` keeps its database apart from any other Memento on this machine. `127.0.0.1` matters too:
   visitors must go through the proxy.

2. Add these lines to `.env`:

   ```bash
   COMPOSE_PROJECT_NAME=memento-demo
   DEMO_MODE=true
   SKIP_PREMIGRATE_BACKUP=1
   ```

   To send visitors to a place where they can open a lasting account, add its address as `DEMO_SIGNUP_URL`: a link
   appears beside **Install Memento**.

   `SKIP_PREMIGRATE_BACKUP` stops the copy of the database made at each start, which would keep the notes of visitors
   longer than 24 hours. Then apply them:

   ```bash
   docker compose up -d
   ```

3. Start the proxy. It must provide HTTPS, limit the size of requests, and pass on the real address of
   visitors, which the limit per address relies on. With [Caddy](https://caddyserver.com):

   ```caddyfile
   demo.example.com {
   	request_body {
   		max_size 5MB
   	}
   	reverse_proxy 127.0.0.1:3000 {
   		header_up -CF-Connecting-IP
   	}
   }
   ```

   With nginx, that is `client_max_body_size 5m;`, `proxy_set_header X-Forwarded-For $remote_addr;` and
   `proxy_set_header CF-Connecting-IP "";`.

4. Open the address in a private window and click **Try the demo**.

## Keep an eye on it

Expired accounts are erased every five minutes, with their files.
`docker compose logs app | grep '\[demo'` shows the accounts that could not be erased, and says when the demo is full.

## Stop it

`docker compose down` takes the demo offline and keeps its data. To let it empty itself first, stop the proxy
and wait 24 hours.
