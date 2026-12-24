[![Memento : le logiciel de prise de notes qui retrouve ce que vous avez oublié. memento-note.com](docs/banner.fr.png)](https://memento-note.com)

[English](README.md) · **Français** · [فارسی](README.fa.md)

# Memento – Le logiciel de prise de notes qui retrouve ce que vous avez oublié

Memento cherche par le sens et fait remonter vos anciennes notes pendant que vous écrivez. Installez-le sur votre
propre ordinateur ou utilisez-le en ligne sur **[memento-note.com](https://memento-note.com)**. Des notes, des cartes
de révision et des pages web, avec l’IA seulement si vous le voulez.

[<img src="docs/try-demo.fr.png" alt="Essayer la démo" height="44">](https://demo.memento-note.com)

Un clic, sans compte : des notes d’exemple dans un espace à vous, effacé au bout de 24 heures. L’IA est simulée dans la démo.

![L’écran d’accueil de Memento](docs/home.fr.png)

[![Offrez-moi un café sur Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/mementonote)

## Ce que fait Memento

- **Il cherche par le sens.** Cherchez « budget voyage » et la note « Dépenses Lisbonne » apparaît.
- **Memory Echo.** Pendant que vous écrivez, vos anciennes notes sur le même sujet s’affichent à côté de la page.
- **Il répond à partir de vos notes.** Posez une question : la réponse arrive avec les notes d’où elle vient.
- **Des carnets à votre façon.** Chacun garde son affichage (liste, galerie, tableau ou kanban), avec des sous-carnets, des étiquettes et des rappels.
- **Vos tâches au même endroit.** Toutes les cases à cocher de vos notes, avec une date et une priorité, en liste ou en calendrier.
- **Un journal.** Une note par jour, avec un calendrier pour ouvrir n’importe quel jour.
- **Il vous aide à retenir.** Des cartes de révision tirées de vos notes, avec répétition espacée.
- **Il réfléchit avec vous.** Du brainstorming sur un canevas, des dessins, des schémas et des diapositives.
- **Il publie.** Une note ou un carnet entier devient une page web.
- **Vous partez quand vous voulez.** Import depuis Evernote, Notion et Markdown ; export complet en Markdown, pièces jointes comprises.
- **Il parle 15 langues**, y compris celles qui s’écrivent de droite à gauche.

Les notes, les carnets, l’import, l’export et la publication fonctionnent sans aucune IA. Ajoutez OpenAI, Mistral,
OpenRouter, DeepSeek ou tout service compatible OpenAI avec votre propre clé, ou faites tourner les modèles chez vous
avec Ollama ou LM Studio. Rien n’est envoyé à un service d’IA tant que chaque personne ne l’a pas accepté dans ses
paramètres, à une exception près : quand un fournisseur est configuré, il vérifie le texte d’une page avant qu’elle
soit publiée.

Le [guide d’utilisation](memento-note/content/help/fr/README.md) explique chaque fonction avec des captures
d’écran, dans les mêmes 15 langues. Il est aussi dans l’application, derrière le **?** en bas de la barre latérale.

## Installation

Sans rien installer : [la démo](https://demo.memento-note.com), ou un compte sur [memento-note.com](https://memento-note.com).

Sur votre propre ordinateur, Memento tourne dans Docker, sous Linux, sous Windows et dans WSL. Les images se
téléchargent prêtes à l’emploi, pour les processeurs de PC (amd64) et ARM (arm64, par exemple un Raspberry Pi 4 ou 5) :
environ 500 Mo pour Memento, plus PostgreSQL et Redis.

**L’installation en vidéo (2 min 39) :**

[<img src="docs/install-video.fr.jpg" alt="Regarder la vidéo d’installation sur YouTube" width="560">](https://youtu.be/0RZetNpwXkQ)

### Linux

Il vous faut [Docker Engine](https://docs.docker.com/engine/install/) avec le plugin Compose, et Git.

```bash
git clone https://github.com/serameza/memento.git memento
cd memento
./setup.sh
```

### Windows

Il vous faut [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/), démarré, et
[Git](https://git-scm.com/download/win). Dans PowerShell :

```powershell
git clone https://github.com/serameza/memento.git memento
cd memento
powershell -ExecutionPolicy Bypass -File setup.ps1
```

### WSL

Suivez les étapes de Linux dans votre terminal WSL. Docker peut être soit Docker Desktop, avec votre distribution
activée dans _Settings → Resources → WSL integration_, soit Docker Engine installé dans WSL. Clonez dans votre dossier
personnel Linux plutôt que sous `/mnt/c` : la construction y est bien plus rapide.

### Serveurs à la maison et panneaux d’hébergement

CasaOS, ZimaOS, Cosmos, Coolify, Dokploy, Runtipi, TrueNAS, Unraid, OpenMediaVault et Portainer : prenez les fichiers
prêts à l’emploi dans [`deploy/`](deploy/README.fr.md). Il n’y a rien à cloner.

### Ensuite

Ouvrez <http://localhost:3000> et créez votre compte. **Le premier compte est l’administrateur.** Chaque nouveau compte
commence avec un carnet _Premiers pas_ de trois courtes notes, dans sa propre langue.

L’administrateur gère les autres comptes :

- _Administration → Utilisateurs_ : ajouter une personne, lui donner un nouveau mot de passe, la nommer administrateur, supprimer un compte.
- _Administration → Paramètres_ : fermer les inscriptions, pour que seul l’administrateur ajoute des personnes.

Le script d’installation écrit un fichier `.env` avec des secrets tirés au hasard, télécharge les images et démarre le
tout. Pour utiliser une autre adresse ou un autre port, indiquez-le la première fois :

```bash
MEMENTO_URL=https://notes.example.com APP_PORT=3000 ./setup.sh
```

```powershell
powershell -ExecutionPolicy Bypass -File setup.ps1 -Url https://notes.example.com -Port 3000
```

Placez un proxy inverse en HTTPS (Caddy, nginx, Traefik) devant Memento avant de l’ouvrir sur internet.

### Ajouter l’IA

Tout se trouve dans _Administration → Paramètres_ : choisissez un fournisseur et collez une clé. Pour tout garder sur
votre machine :

```bash
docker compose --profile ollama up -d
docker compose exec ollama ollama pull embeddinggemma   # recherche par le sens
docker compose exec ollama ollama pull qwen3:4b         # réponses, titres, étiquettes
```

Choisissez ensuite _Ollama_ dans _Administration → Paramètres_, avec l’adresse `http://ollama:11434`. Les vecteurs sont
acceptés jusqu’à 1536 dimensions. Si vous changez plus tard de modèle d’embedding, chaque personne indexe de nouveau
ses notes depuis _Paramètres → Données_.

### Mettre à jour

```bash
git pull
docker compose pull
docker compose up -d
```

Pour lancer vos propres modifications : `docker compose up -d --build` (environ 4 Go de mémoire libre, 10 Go de disque
et 5 à 15 minutes).

La base de données est enregistrée dans le volume `backups` avant chaque migration.

### Sauvegarder et restaurer

Ces commandes sont les mêmes sur tous les systèmes. Celle-ci écrit la base de données dans `memento.dump` :

```bash
docker compose exec postgres pg_dump -U memento -Fc -f /tmp/memento.dump memento
docker compose cp postgres:/tmp/memento.dump memento.dump
```

Les fichiers envoyés sont dans le volume `uploads`, et vos secrets dans `.env`. Gardez les deux avec la base de
données : sans `MASTER_ENCRYPTION_KEY`, les clés d’API, le mot de passe SMTP et les jetons des intégrations enregistrés
dans Memento ne peuvent plus être relus.

Pour restaurer :

```bash
docker compose stop app mcp
docker compose cp memento.dump postgres:/tmp/memento.dump
docker compose exec postgres pg_restore -U memento -d memento --clean --if-exists /tmp/memento.dump
docker compose start app mcp
```

### En cas de problème

- `docker compose ps` montre ce qui tourne, et `docker compose logs app --tail 100` ce que dit l’application.
- _Le port 3000 est déjà utilisé_ : changez `APP_PORT` et `NEXTAUTH_URL` dans `.env`, puis relancez
  `docker compose up -d`.
- La connexion vous ramène à la page de connexion : `NEXTAUTH_URL` dans `.env` doit être exactement l’adresse que vous
  tapez dans le navigateur.
- `docker compose down` arrête tout et garde vos notes. **Ajouter `-v` les supprime.**

## Connecter Claude, Cursor ou un autre client MCP

Memento comprend un serveur [MCP](https://modelcontextprotocol.io) avec 37 outils : chercher, lire, écrire, ranger,
poser des rappels. Créez une clé dans _Paramètres → Outils d’IA (MCP)_, puis :

```bash
claude mcp add --transport http memento http://localhost:3000/mcp --header "x-api-key: YOUR_KEY"
```

Une clé n’ouvre que les notes de la personne qui l’a créée.

## Liens utiles

- 🌐 [Memento en ligne](https://memento-note.com) : le même Memento, hébergé, mis à jour et sauvegardé pour vous.
  L’offre gratuite a des notes illimitées. **Pro coûte 9,90 € par mois** et comprend l’IA, sans clé à gérer.
- 👀 [La démo, sans compte](https://demo.memento-note.com)
- 🎬 [La vidéo d’installation](https://youtu.be/0RZetNpwXkQ)
- 📚 [Guide d’utilisation](memento-note/content/help/fr/README.md)
- 🔌 [Connecter Claude, Cursor ou un autre client MCP](#connecter-claude-cursor-ou-un-autre-client-mcp)
- 💬 [Discussions](https://github.com/serameza/memento/discussions)
- 🏷️ [Versions](https://github.com/serameza/memento/releases)

## Bon à savoir

- Les curseurs en direct dans les brainstormings partagés demandent le serveur temps réel séparé (`socket-server.ts`),
  que le fichier Compose ne démarre pas encore. Tout le reste fonctionne sans lui.
- Sans serveur SMTP, un mot de passe oublié ne peut pas être réinitialisé par e-mail. Donnez-en un nouveau à la
  personne dans _Administration → Utilisateurs_ ou, pour le seul administrateur, depuis le serveur :
  `docker compose exec app node scripts/reset-password.mjs person@example.com`
- Les mots de passe sont hachés. Les clés d’API, le mot de passe SMTP et les jetons des intégrations sont chiffrés dans
  la base de données, et la page d’administration ne les affiche plus jamais. Vos notes ne sont pas chiffrées :
  protégez le serveur et ses sauvegardes.
- Pour faire essayer Memento sans compte, ouvrez une [démo publique](docs/DEMO.md) (page en anglais).

## Contribuer

Les signalements de bugs, les traductions et le code sont bienvenus : voir [CONTRIBUTING.md](CONTRIBUTING.md) (en
anglais). Pour une faille de sécurité, voir [SECURITY.md](SECURITY.md) (en anglais).

Construit avec Next.js, PostgreSQL avec pgvector, Prisma, Tiptap et Excalidraw.

## Soutenir le projet

Si Memento vous aide, vous pouvez [m’offrir un café](https://ko-fi.com/mementonote).

## Licence

Le code de Memento est public, sous la [Sustainable Use License](LICENSE) :

- Vous pouvez l’installer, l’utiliser et le modifier gratuitement, chez vous ou dans votre entreprise.
- Vous ne pouvez pas le vendre, ni le proposer à d’autres personnes comme service payant.
- La licence couvre le code, pas le nom ni le logo de Memento.

Pour tout autre usage, écrivez à contact@memento-note.com.
