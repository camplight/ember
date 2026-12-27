# Putting Ember online

The game is one Node.js process that serves the page and keeps the shared fire. It needs Node 20 or newer, a folder that survives restarts, and something in front of it for HTTPS. With 30 synthetic players it used about 8% of one processor core and well under 100 MB of memory.

| Setting | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `8080`, `0.0.0.0` | Where the server listens |
| `EMBER_BASE` | empty | The folder of the site it lives in, such as `/ember`. Empty when it has a name of its own. |
| `EMBER_DATA` | `./data` | Folder that holds the saved fire. Back this up. |
| `EMBER_RELOAD` | off | `5` looks every five seconds for new code, saves the fire and exits, so systemd or Supervisor starts the new version. Not needed with Docker. |
| `EMBER_STORE` | `sqlite` | `file` forces the JSON file store |
| `EMBER_MAX_GUESTS` | `40` | How many flames fit around the fire at once |
| `EMBER_SEATS_PER_ADDRESS` | `20` | How many of them may come from one address. Raise it for an office or an event where everyone shares one connection. |
| `EMBER_RATE_PER_ADDRESS` | `300` | Requests a second allowed from one address, with twice that in a burst |
| `EMBER_TRUST_PROXY` | off | `1` behind nginx, Caddy or another proxy, so the limits see visitors instead of the proxy. Leave it off when players reach the game directly. |

Run one process per fire. `GET /healthz` answers `{"ok":true}`.

## A small server of its own

This is the plan for https://xmas2026.camplight.net/ember/. `server/` holds the game and Caddy in Docker. `server/cloud-init.sh` sets up a fresh Ubuntu 24.04 machine by itself: it installs Docker, fetches the public repository, starts the game with HTTPS, and then looks for new commits on `main` every two minutes. If a commit does not build, the running version stays up and the next one is tried.

You need `linode-cli` for the account that holds the DNS zone, or any other host with cloud-init (DigitalOcean calls it User Data). From the root of the project:

```bash
# 1. The server: Linode 2 GB in Frankfurt, $12 a month when this was written
linode-cli linodes create --label ember --region eu-central --type g6-standard-1 \
  --image linode/ubuntu24.04 --root_pass "$(openssl rand -base64 30)" \
  --authorized_keys "$(cat ~/.ssh/id_ed25519.pub)" \
  --metadata.user_data "$(base64 < deploy/server/cloud-init.sh | tr -d '\n')" \
  --text --no-headers --format id,ipv4
IP=...        # the address it prints

# 2. The name: an A record from the host in SITE to that address
linode-cli domains records-create ZONE_ID --type A --name xmas2026 --target "$IP" --ttl_sec 300

# 3. Watch it arrive, then open the game
ssh root@"$IP" tail -f /var/log/ember-setup.log
curl -sI https://xmas2026.camplight.net/ember/
```

If your SSH key has another name, change it in step 1. Whoever can push to `main` decides what the server runs, so keep that right to people you trust.

For another name, repository or folder, change the lines at the top of `server/cloud-init.sh` and `EMBER_BASE` in `server/compose.yaml`.

On the server, `ember-update now` rebuilds at once, `docker compose -f /opt/ember/deploy/server/compose.yaml logs -f` shows what it is doing, and the fire lives in the Docker volume `ember_fire`.

## On a server that already runs nginx

Start the game with Docker (`docker compose up -d --build` in the root of the project) or without it (`ember.service`), then use `nginx.conf` and `certbot`. With Docker, start it as `EMBER_TRUST_PROXY=1 docker compose up -d --build`. `Caddyfile` does the same for Caddy.

## With RunCloud

On a server managed by RunCloud:

1. **Web Application > Create > Git Repository**, choose `camplight/ember` and `main`, domain `xmas2026.camplight.net`, stack **Native NGINX + Custom config**.
2. Check `node -v` on the server. RunCloud's guide shows [how to install a newer Node](https://runcloud.io/docs/install-and-run-nodejs).
3. **Supervisor > Add job**, user = the web application's user, one process, start and restart by itself, directory = the web application's folder, command:
   `/usr/bin/env PORT=8626 HOST=127.0.0.1 EMBER_BASE=/ember EMBER_RELOAD=5 EMBER_TRUST_PROXY=1 EMBER_DATA=/home/USER/ember-data /usr/bin/node --no-warnings server/server.mjs`
4. **NGINX Config > Create Config** at server level with the text of `runcloud-nginx.conf`.
5. **SSL/TLS > Let's Encrypt** for the domain.

With RunCloud's Git webhook on, every push to `main` goes live by itself.

## What was tried

On an Ubuntu 24.04 test machine, over plain HTTP: the Docker image, both compose files, `nginx.conf`, `runcloud-nginx.conf`, and `cloud-init.sh` with a local copy of the repository, including an update, a commit that did not build and restarts. The fire carried on each time. Its package, firewall and swap lines were only checked, not run.

Not tried: a real Linode, the certificate, `ember.service` on a real machine, and RunCloud itself.
