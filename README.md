# LuxView Quote Software

Window & door quoting app for building hybrid offerings from per-position revisions, and presenting multiple price points ("money models") to customers.

## Stack

Node.js + Express + SQLite (`better-sqlite3`), session-based auth, plain HTML/CSS/JS frontend (no build step).

## Setup

```
npm install
npm start
```

The server runs on `http://localhost:3000` and creates `data/luxview.sqlite` on first run, seeded with demo accounts and one demo project:

| Role     | Email                    | Password    |
|----------|---------------------------|-------------|
| Admin    | admin@luxview.test        | admin123    |
| Dealer   | dealer@luxview.test       | dealer123   |
| Customer | customer@luxview.test     | customer123 |

## Features

- **Login portal** with three roles: admin, dealer, customer. Dealers can create customer accounts (`/admin.html`); admins can create any role.
- **Projects portal** (`/portal.html`) lists all deals scoped to the signed-in user (admin sees everything, dealers see their own projects, customers see projects assigned to them), each with an auto-generated unique quote number (`Q-2026-0001`, ...).
- **Hybrid quote builder** (`/quote.html?project=<id>`) — per-window/door "positions" with multiple priced revisions plus a live "Hybrid" column reflecting the currently selected mix. Selecting revisions updates rolling totals against the client's target budget in real time.
- **Materials cost engine**: the Pricing Portal defines cost per linear foot of profile and per square foot of glass by system/type; the revision editor computes dealer cost from a position's perimeter/area/install cost, then applies a dealer markup % to produce customer cost.
- **Dealer vs. customer cost views**: dealers/admins can toggle between cost bases; customers only ever see customer-facing pricing and can only choose between revisions — they cannot see margins or edit anything else.
- Dealer- and customer-facing PDF exports (browser print), CSV schedule intake, and JSON project export.

## Data model

SQLite tables: `users`, `projects`, `positions`, `revisions`, `pricing_catalog`, `sessions` — see `db/schema.sql`.

## Deploying

The app is a single Node process with an on-disk SQLite file, so the two things any host needs to provide are: a **persistent volume/disk** (otherwise the database resets on every redeploy) and a real **`SESSION_SECRET`** (the server refuses to boot in production without one). See `.env.example` for every variable it reads.

### Render

`render.yaml` is a ready-to-use Blueprint: create a new Blueprint instance pointing at this repo and Render will provision the web service plus a 1GB disk mounted at `/data`.

1. Push this repo to GitHub, then in Render: **New → Blueprint**, pick the repo.
2. Render generates `SESSION_SECRET` for you. Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` (and optionally `ADMIN_NAME`) in the service's environment tab — these bootstrap your one real admin account since `SEED_DEMO_DATA=false` is set in the blueprint, so no demo accounts with known passwords go live.
3. Deploy. Log in as your admin at the Render URL, then use `/admin.html` to create dealer/customer accounts.

Note: persistent disks require a paid instance type (the blueprint defaults to `starter`, ~$7/mo) — Render's free tier has no disk, so the SQLite file (and every quote in it) is wiped on each redeploy/restart. Fine for a one-off demo, not for real use.

### Railway

`railway.json` sets the build/start commands; Railway auto-detects this as a Node app via Nixpacks.

1. Push this repo to GitHub, then in Railway: **New Project → Deploy from GitHub repo**.
2. In the service's **Variables** tab set `NODE_ENV=production`, `SESSION_SECRET` (generate one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), `SEED_DEMO_DATA=false`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
3. Add a **Volume** (service settings → Volumes), mount it at `/data`, and set `DATA_DIR=/data` as a variable so the SQLite file lives on it instead of the ephemeral container filesystem.
4. Deploy, then log in as your admin and create the rest of your accounts via `/admin.html`.

### Trying it without persistence

For a quick throwaway preview on either platform, skip the disk/volume step and leave `SEED_DEMO_DATA` unset — you'll get the demo accounts from the table above, but the database resets on every redeploy.
