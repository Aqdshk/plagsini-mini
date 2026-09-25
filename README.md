# Plagsini Mini

EV charging PWA for a personal property: a house, a homestay, a small shop.
A guest scans the QR sticker on the charger, reads the price and how to
charge, enters a name and phone number, and starts. The live screen shows
SOC, current, energy and power. When the charge ends the guest sees the total
(kWh × the charger's rate) and the owner's DuitNow QR, and pays. The owner
marks it paid in the admin screens.

Built from HICOM Charge (`Aqdshk/hicom-charge`), same stack and deploy shape.

## Shape

```
guest phone  ->  Plagsini Mini (this app)  ->  PlagSini / C Zero  ->  charger
                 Next.js + Postgres            charger.czeros.tech     OCPP
```

The PlagSini partner API key lives only in server-side code. PlagSini is given
an opaque `guest-<id>` customer id; the guest's name and phone stay here.

- **Guests** have no account. The browser that starts a charge gets a random
  device cookie, and only that browser can watch, stop, or see the bill for
  its charges.
- **Owner** signs in at `/login`. There is no sign-up page; accounts are made
  with `scripts/create-admin.mjs`.
- **Rate** is per charger, RM per kWh, set in Admin → Chargers. It is copied
  onto each session at start, so changing the price never reprices an old bill.
- **Payment** is manual: DuitNow QR, payee name and a note set in Admin →
  Payment. The guest can tap "I have paid"; only the owner can mark it paid.

## Screens

| Path | Who | What |
| --- | --- | --- |
| `/c/<charge point id>` | guest | QR landing: price, steps, details form, start |
| `/session/<ref>` | guest | live SOC, A, kWh, kW, V, duration, cost so far, stop |
| `/receipt/<ref>` | guest | total, DuitNow QR, reference to put in the transfer |
| `/` | guest | this phone's charges and anything unpaid |
| `/admin` | owner | sessions, mark paid / waive, month totals, CSV |
| `/admin/bays` | owner | chargers and their rates |
| `/admin/payment` | owner | property name, DuitNow QR, payee, contact |
| `/admin/qr` | owner | printable QR stickers with the rate on them |

## Run it locally

```bash
cp .env.example .env
docker compose up -d db
cd web && cp ../.env.example .env.local
npx drizzle-kit migrate
node scripts/create-admin.mjs owner@example.com "Owner" "password123"
npm run dev -- -p 3100
```

With `PLAGSINI_PARTNER_API_KEY=replace-me` the app runs on simulated chargers
and says so on every screen. Add a charger by typing any charge point id in
Admin → Chargers, then open `/c/<that id>`.

## Going live

Needed on the PlagSini side:

1. Tenant `mini` (created 2026-09-25).
2. The owner's chargers moved into it: CSMS dashboard → Chargers → Actions →
   Edit charger → Tenant.
3. A partner key issued with `controls_tenant=mini`, put in the server `.env`.

Deploy through GitHub Actions (`deploy.yml`, manual), the same as HICOM:
compose project `mini`, containers `mini-web` (127.0.0.1:3300), `mini-db`
(127.0.0.1:5433), `mini-backup`, checkout at `~/mini`, nginx vhost
`ops/nginx/mini.conf`. Every compose command on the server needs `-p mini`,
because the CSMS and HICOM live on the same box.

```bash
gh workflow run deploy.yml -R Aqdshk/plagsini-mini -f ref=master
```

The first install on a server is by hand, once: clone, `.env`, and
`sudo docker compose -p mini up -d db backup`, because the workflow never
starts or restarts the database (`--no-deps`). After that every deploy goes
through the workflow.

Moving to another VPS: see [ops/MIGRATE.md](ops/MIGRATE.md).
