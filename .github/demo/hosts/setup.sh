# What the demo finds in each server.
set -e
chmod 600 /etc/ssh/ssh_host_ed25519_key

mkdir -p /srv/shop/releases/2026-12-18 /srv/shop/releases/2026-12-21 /srv/shop/shared
ln -s releases/2026-12-21 /srv/shop/current
printf '#!/bin/sh\nset -e\n' > /srv/shop/deploy.sh
chmod +x /srv/shop/deploy.sh
head -c 1130 /dev/zero | tr '\0' '#' > /srv/shop/README.md
head -c 412 /dev/zero | tr '\0' '#' > /srv/shop/docker-compose.yml
chown -R deploy:deploy /srv/shop

rm -f /etc/nginx/http.d/default.conf /etc/motd
cat > /etc/nginx/http.d/shop.conf <<'CONF'
server {
  listen 80;
  server_name shop.example;
  root /srv/shop/current;
}
CONF

# The prompt, and the folder told to the terminal so that the files pane follows it.
cat > /home/deploy/.bashrc <<'RC'
export PS1='\[\e[32m\]\u@\h\[\e[0m\]:\[\e[34m\]\w\[\e[0m\]$ '
alias ls="ls --color=auto"
PROMPT_COMMAND='printf "\e]7;file://%s%s\e\\" "$HOSTNAME" "$PWD"'
RC
echo '. ~/.bashrc' > /home/deploy/.bash_profile
mkdir -p /home/deploy/backups
printf 'x' > /home/deploy/notes.md
chown -R deploy:deploy /home/deploy
chmod 700 /home/deploy/.ssh
chmod 600 /home/deploy/.ssh/authorized_keys
