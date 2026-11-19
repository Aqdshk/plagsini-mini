# Moving Plagsini Mini to a new VPS

Nothing in the code assumes a host. The server-specific pieces are the GitHub
secrets, the `.env` on the server, the nginx vhost, DNS and the database. Move
them in this order and the old server keeps serving until DNS flips.

## 1. Prepare the new server

Docker with the compose plugin, nginx, certbot, git. A sudo user for deploys
(the workflow uses `sudo docker`).

```bash
# Read-only deploy key so the server can pull the repo
ssh-keygen -t ed25519 -N "" -C "mini-deploy@<new-host>" -f ~/.ssh/mini_deploy
cat >> ~/.ssh/config <<'EOF'
Host github-mini
  HostName github.com
  User git
  IdentityFile ~/.ssh/mini_deploy
  IdentitiesOnly yes
EOF
```

Add `~/.ssh/mini_deploy.pub` to the repo: Settings → Deploy keys, read-only.
Then `git clone github-mini:Aqdshk/plagsini-mini.git ~/mini`.

## 2. Copy `.env`

Copy `~/mini/.env` from the old server as-is (`scp`, then `chmod 600`). It
holds the partner key, `AUTH_SECRET` and the Postgres password; the database
dump below only restores if `POSTGRES_PASSWORD` matches. If the new server
has nothing else on it, `WEB_PORT`/`DB_PORT` can stay as they are.

## 3. Move the database

On the old server, a fresh dump (the nightly ones are in the `mini_mini-backups`
volume too):

```bash
sudo docker exec mini-db pg_dump -U mini -d plagsini_mini -Fc > ~/mini-$(date +%F).dump
```

Copy it across, then on the new server:

```bash
cd ~/mini
sudo docker compose -p mini up -d db backup
sudo docker exec -i mini-db pg_restore -U mini -d plagsini_mini --clean --if-exists < ~/mini-<date>.dump
```

Admin logins, chargers, rates, the DuitNow QR and every bill are all in the
database, so nothing else needs copying.

## 4. Point CI at the new server

Make a CI key on the new server's deploy user and set the repo secrets:

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions-mini@<new-host>" -f ci_key
# append ci_key.pub to the deploy user's ~/.ssh/authorized_keys on the new server
gh secret set VPS_SSH_KEY -R Aqdshk/plagsini-mini < ci_key
gh secret set VPS_HOST -R Aqdshk/plagsini-mini -b "<new ip>"
gh secret set VPS_PORT -R Aqdshk/plagsini-mini -b "<ssh port>"
gh secret set VPS_USER -R Aqdshk/plagsini-mini -b "<user>"
rm ci_key ci_key.pub
```

Then `gh workflow run deploy.yml -R Aqdshk/plagsini-mini -f ref=master`. It
builds, migrates (a no-op on a restored database) and starts `mini-web`.
If the new server is not using port 3300, change it in `deploy.yml`'s health
check and in the nginx vhost.

## 5. nginx and TLS

`ops/nginx/mini.conf` is the live post-certbot file. The new server has no
certificate yet, so install it without the `# managed by Certbot` lines
(certbot puts them back in step 6):

```bash
grep -v "managed by Certbot" ~/mini/ops/nginx/mini.conf | sudo tee /etc/nginx/sites-available/mini.conf > /dev/null
```

Then add `listen 80; listen [::]:80;` inside the first `server` block, delete
the now-empty second one, and:

```bash
sudo ln -s /etc/nginx/sites-available/mini.conf /etc/nginx/sites-enabled/mini.conf
sudo nginx -t && sudo systemctl reload nginx
```

## 6. Flip DNS, then certificate

Change both the `home` and `mini` A records in the plagsini.com zone to the
new IP (DNS only, not proxied). The app is served at home.plagsini.com;
mini.plagsini.com only redirects there, for the QR stickers and installed apps
that still use it. Once both resolve there:

```bash
sudo certbot certonly --nginx -d home.plagsini.com
sudo certbot certonly --nginx -d mini.plagsini.com
```

then install `ops/nginx/mini.conf` as is.

If the domain changes, set `APP_BASE_URL` in `.env` and redeploy, then
reprint the QR stickers from Admin → QR codes: they encode the full URL.

## 7. Retire the old copy

After a day of the new server taking traffic:

```bash
sudo docker compose -p mini down           # keeps volumes
sudo rm /etc/nginx/sites-enabled/mini.conf && sudo nginx -t && sudo systemctl reload nginx
```

Remove the old CI key line (`github-actions-mini@plagsini`) from the old
server's `authorized_keys`, and delete the old deploy key from the repo.
Keep the old volumes until a restore on the new server has been checked.
