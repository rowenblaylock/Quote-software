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

SQLite tables: `users`, `projects`, `positions`, `revisions`, `pricing_catalog` — see `db/schema.sql`.
