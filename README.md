# HICOM Charge

Internal EV charging PWA for HICOM. Staff register, start and stop a charge, and
watch it live. No payment: sessions are open-ended and settled internally.

## Shape

```
staff browser  ->  HICOM Charge (this app)  ->  PlagSini / C Zero  ->  charger
                   Next.js + Postgres          charger.czeros.tech    OCPP
```

This app is both the PWA and the thin backend behind it. The PlagSini partner
API key lives only in server-side route handlers and never reaches the browser.
HICOM owns all staff data (name, plate, email, phone); PlagSini stores none of
it and receives only an opaque `customer_id` for its audit trail.

## Run it

```bash
cp .env.example .env      # fill PLAGSINI_PARTNER_API_KEY and AUTH_SECRET
docker compose up --build
```

App on http://localhost:3000.

For fast iteration without rebuilding the image:

```bash
docker compose up -d db
cd web && cp ../.env.example .env.local && npm run dev
```

## Where it runs today

Parked on the PlagSini VPS until HICOM provides one, as its own compose project
beside the CSMS stack. Every command needs `-p hicom` or it acts on the wrong
stack.

- Live at https://hicom.plagsini.com, behind nginx with certbot TLS.
- Source on the server is `~/hicom`, a git checkout of
  `github.com/Aqdshk/hicom-charge` pulled with a read-only deploy key.
  `.env` lives only there; it is git-ignored, so deploys never touch it.
- Containers: `hicom-web` (127.0.0.1:3200), `hicom-db`, `hicom-backup`.

Deploy through GitHub Actions, never by hand:

```bash
gh workflow run deploy.yml -f ref=master
```

`deploy.yml` refuses a commit whose CI run (`test.yml`: lint, typecheck,
build) did not pass. It moves the server checkout to that exact commit,
removes untracked files, builds, runs `migrate` before swapping `web`, checks
the container is on the new image, and waits for `/api/version`.

The server used to be updated with `git archive` + `tar`. `tar` only adds and
overwrites, so a file deleted from the repo stayed on the server:
`public/sw.js` lived on after it became a route, and a static file wins over a
route, so the server kept serving the old service worker. `git clean` in the
deploy is what stops that happening again.

## Migrating to the HICOM VPS

Nothing in the code assumes a host. Copy this directory up, put the real values
in `.env`, run the same `docker compose up --build -d`, and point a domain at
port 3000 through nginx with TLS. That is the whole migration.

Two things must be arranged on the PlagSini side first:

1. A partner key issued with `controls_tenant=hicom`.
2. The HICOM chargers tagged with `chargers.tenant = 'hicom'`.
