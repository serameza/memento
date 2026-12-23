**English** · [Français](README.fr.md)

# Memento on a home server or a hosting panel

[`compose.yaml`](compose.yaml) installs Memento on its own: one file, nothing to fill in. It creates its passwords
the first time and keeps them.

```bash
curl -O https://raw.githubusercontent.com/serameza/memento/main/deploy/compose.yaml
docker compose up -d
```

Then open `http://<address of your server>:3000` and create your account. **The first account is the administrator.**

## On your platform

| Platform       | File                                                       | How                                                                                                                                                  |
| -------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| CasaOS, ZimaOS | [`casaos/docker-compose.yml`](casaos/docker-compose.yml)   | Install a customized app, import the file. Memento is on port 3080.                                                                                  |
| Cosmos         | [`cosmos/cosmos-compose.json`](cosmos/cosmos-compose.json) | ServApps, import a Compose file, choose the address.                                                                                                 |
| Coolify        | [`coolify/docker-compose.yml`](coolify/docker-compose.yml) | New resource, _Docker Compose Empty_, paste the file.                                                                                                |
| Dokploy        | [`dokploy/`](dokploy)                                      | Create a Compose service, paste `docker-compose.yml`, then the variables listed in `template.toml` with your own secrets. Add a domain on port 3000. |
| Runtipi        | [`runtipi/memento/`](runtipi/memento)                      | Copy the folder into `apps/` of [your own app store](https://runtipi.io/docs/guides/create-your-own-app-store).                                      |
| TrueNAS        | [`compose.yaml`](compose.yaml)                             | Apps, Discover, _Install via YAML_, paste the file.                                                                                                  |
| Unraid         | [`compose.yaml`](compose.yaml)                             | Paste it in the Docker Compose Manager plugin.                                                                                                       |
| OpenMediaVault | [`compose.yaml`](compose.yaml)                             | Paste it in the compose plugin.                                                                                                                      |
| Portainer      | [`compose.yaml`](compose.yaml)                             | Add a stack, paste the file.                                                                                                                         |

Each file was started with Docker on a PC and used in a browser. The CasaOS, Cosmos and Dokploy files were also
installed from the screens of these three platforms. The other platforms have not been tried yet: if something does not work on yours, [tell us](https://github.com/serameza/memento/issues).

## Address and port

With `compose.yaml`, set these variables if you need them:

| Variable      | Use                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `MEMENTO_URL` | The address people type, such as `https://notes.example.com`. The links in e-mails and published pages use it. |
| `APP_PORT`    | The port on your server, `3000` if you say nothing.                                                            |

Put HTTPS in front of Memento before you open it to the internet.

## Update and back up

```bash
docker compose pull
docker compose up -d
```

Your data is in five volumes: `database`, `uploads`, `backups`, `redis` and `secrets`. Keep `secrets` with the
database: without it, the AI keys that people saved cannot be read again.
