#!/bin/bash
# Paste this into "Add User Data" when creating a fresh Ubuntu 24.04 server (Linode, or any host with cloud-init).
# It installs Docker, fetches the public repository, starts the game with HTTPS, and then looks for new commits
# every two minutes. No secrets inside.
SITE=xmas2026.camplight.net
REPO=https://github.com/camplight/ember.git
BRANCH=main
HOME_DIR=/opt/ember

set -u; export DEBIAN_FRONTEND=noninteractive; exec >> /var/log/ember-setup.log 2>&1; date
until apt-get update && apt-get install -y docker.io docker-compose-v2 docker-buildx git ufw unattended-upgrades; do sleep 10; done
ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw allow 443/udp; ufw --force enable
[ -f /swapfile ] || { fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; }

until [ -d "$HOME_DIR/.git" ] || git clone --branch "$BRANCH" "$REPO" "$HOME_DIR"; do sleep 10; done

cat > /usr/local/bin/ember-update <<UPDATE
#!/bin/bash
# Fetch new commits and rebuild when there are any. "ember-update now" rebuilds in any case.
export SITE="$SITE"; cd $HOME_DIR || exit 1; run() { docker compose -f deploy/server/compose.yaml "\$@"; }
git fetch -q origin $BRANCH || exit 1; live=.git/ember-live; old=\$(cat \$live 2>/dev/null); new=\$(git rev-parse origin/$BRANCH)
if [ "\$old" != "\$new" ] || [ "\${1:-}" = now ]; then
  date; git reset -q --hard "\$new" && run up -d --build --quiet-pull || exit 1      # not marked as live, so the next look tries again
  [ -z "\$old" ] || git diff --quiet "\$old" "\$new" -- deploy/server || run restart web
  echo "\$new" > \$live; docker image prune -f > /dev/null
fi
UPDATE
chmod +x /usr/local/bin/ember-update; /usr/local/bin/ember-update now
echo '*/2 * * * * root flock -n /run/ember-update.lock /usr/local/bin/ember-update >> /var/log/ember-update.log 2>&1' > /etc/cron.d/ember
date; echo 'Ember is set up.'
