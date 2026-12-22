# Contributing

Bug reports, translations and pull requests are welcome.

- **Bugs**: say what you did, what you expected and what happened, with your version and browser.
- **Ideas**: open a discussion first. One person maintains Memento, and it is better to agree before
  you write code.
- **Translations**: the texts are in `memento-note/locales/<language>.json` (15 languages). Every key
  must exist in every file.

## Running the code

You need Node.js 22, and PostgreSQL 16 with [pgvector](https://github.com/pgvector/pgvector).

```bash
docker run -d --name memento-dev-db -p 5432:5432 -e POSTGRES_USER=memento -e POSTGRES_PASSWORD=memento -e POSTGRES_DB=memento pgvector/pgvector:pg16
docker run -d --name memento-dev-redis -p 6379:6379 redis:7-alpine

cd memento-note
cp .env.example .env
npm ci
npx prisma migrate deploy
npm run dev
```

When you change `prisma/schema.prisma`, create the migration with `npx prisma migrate dev --create-only` and delete
the three `DROP INDEX` lines it adds for `Note_tsv_gin_idx` and the two `…_hnsw_idx` indexes: Prisma does not know
about them. Then run `npm run sync-schema` in `mcp-server`.

Before you open a pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run format
```

## Licence of contributions

Memento is published under the [Sustainable Use License](LICENSE), and the hosted service that pays for it
runs the same code. By opening a pull request, you confirm that you wrote the change or have the right to
submit it, and you allow the publisher of Memento to use it, change it and publish it under any licence
terms. You keep the copyright on your work.
