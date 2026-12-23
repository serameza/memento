[English](README.md) · **Français**

# Memento sur un serveur à la maison ou un panneau d’hébergement

[`compose.yaml`](compose.yaml) suffit pour installer Memento : un seul fichier, rien à remplir. Il crée ses mots de
passe la première fois et les garde.

```bash
curl -O https://raw.githubusercontent.com/serameza/memento/main/deploy/compose.yaml
docker compose up -d
```

Ouvrez ensuite `http://<adresse de votre serveur>:3000` et créez votre compte. **Le premier compte est
l’administrateur.**

## Sur votre plateforme

| Plateforme     | Fichier                                                    | Comment faire                                                                                                                                               |
| -------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CasaOS, ZimaOS | [`casaos/docker-compose.yml`](casaos/docker-compose.yml)   | Installer une application personnalisée, importer le fichier. Memento est sur le port 3080.                                                                 |
| Cosmos         | [`cosmos/cosmos-compose.json`](cosmos/cosmos-compose.json) | ServApps, importer un fichier Compose, choisir l’adresse.                                                                                                   |
| Coolify        | [`coolify/docker-compose.yml`](coolify/docker-compose.yml) | Nouvelle ressource, _Docker Compose Empty_, coller le fichier.                                                                                              |
| Dokploy        | [`dokploy/`](dokploy)                                      | Créer un service Compose, coller `docker-compose.yml`, puis les variables de `template.toml` avec vos propres secrets. Ajouter un domaine sur le port 3000. |
| Runtipi        | [`runtipi/memento/`](runtipi/memento)                      | Copier le dossier dans `apps/` de [votre propre catalogue](https://runtipi.io/docs/guides/create-your-own-app-store).                                       |
| TrueNAS        | [`compose.yaml`](compose.yaml)                             | Apps, Discover, _Install via YAML_, coller le fichier.                                                                                                      |
| Unraid         | [`compose.yaml`](compose.yaml)                             | Le coller dans le module Docker Compose Manager.                                                                                                            |
| OpenMediaVault | [`compose.yaml`](compose.yaml)                             | Le coller dans le module compose.                                                                                                                           |
| Portainer      | [`compose.yaml`](compose.yaml)                             | Ajouter une stack, coller le fichier.                                                                                                                       |

Chaque fichier a été démarré avec Docker sur un PC et utilisé dans un navigateur. Ceux de CasaOS, Cosmos et Dokploy ont
aussi été installés depuis les écrans de ces trois plateformes. Les autres plateformes n’ont pas encore été essayées : si quelque
chose ne marche pas sur la vôtre, [dites-le](https://github.com/serameza/memento/issues).

## Adresse et port

Avec `compose.yaml`, vous pouvez régler ces variables :

| Variable      | Utilité                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `MEMENTO_URL` | L’adresse que l’on tape, par exemple `https://notes.example.com`. Elle sert aux liens des e-mails et des pages publiées. |
| `APP_PORT`    | Le port sur votre serveur, `3000` si vous ne dites rien.                                                                 |

Mettez HTTPS devant Memento avant de l’ouvrir à internet.

## Mettre à jour et sauvegarder

```bash
docker compose pull
docker compose up -d
```

Vos données sont dans cinq volumes : `database`, `uploads`, `backups`, `redis` et `secrets`. Gardez `secrets` avec la
base : sans lui, les clés d’IA enregistrées ne peuvent plus être lues.
