# Takziv Aviv (תקציבי אביב)

A personal budget management system — tracks an overall budget, logs expenses with supporting documents (invoices/receipts), and automatically calculates the remaining balance.

**Starting budget:** $1,650 for the period 2026-07-03 to 2026-09-30 (editable via the API).

## Tech stack

- **Backend:** Node.js + Express. Storage backend is chosen automatically:
  - No `DATABASE_URL` set → local JSON file (zero-config, good for local dev).
  - `DATABASE_URL` set → Postgres (e.g. a free [Neon](https://neon.tech) database) — **required for hosting on Render's free tier**, since its filesystem is wiped on every restart/redeploy. Uploaded documents are stored as binary data in the database too, so nothing lives on disk in production.
- **Frontend:** Plain HTML/CSS/JS (no build step), Hebrew RTL layout.

## Run locally

```bash
npm install
npm start
```

The app will be available at: `http://localhost:3000`. No database needed — it uses a local JSON file automatically.

## Project structure

```
takziv-aviv/
├── server.js               # Express server + all API routes
├── storage/
│   ├── index.js             # Picks file-store or postgres-store based on DATABASE_URL
│   ├── file-store.js        # Local JSON file backend (dev)
│   └── postgres-store.js    # Postgres backend (production / Neon)
├── public/                  # Frontend files (index.html, styles.css, app.js)
├── data/                    # Local data file (created automatically, gitignored)
└── uploads/                 # Local uploaded documents (gitignored, dev only)
```

## API

| Method | Route | Description |
|---|---|---|
| GET | `/api/summary` | Total budget, total spent, remaining balance, percent used |
| PUT | `/api/budget` | Update the budget (amount/dates/name) |
| GET | `/api/expenses` | List all expenses |
| POST | `/api/expenses` | Create a new expense (multipart, includes a `document` file) |
| GET | `/api/expenses/:id/document` | Stream back the supporting document for an expense |
| DELETE | `/api/expenses/:id` | Delete an expense |

## Push to GitHub

```bash
cd takziv-aviv
git init
git add .
git commit -m "Takziv Aviv - initial version"
git branch -M main
git remote add origin https://github.com/<username>/<repo-name>.git
git push -u origin main
```

## Deployment (free, with data that actually persists)

Since this includes a real backend (Node.js), **GitHub Pages will not work** (it only serves static files).

**1. Create a free Postgres database on Neon**

1. Go to https://neon.tech and sign up (free, no credit card).
2. Create a new project.
3. Copy the connection string shown on the dashboard — it looks like:
   `postgresql://user:password@ep-xxxx.neon.tech/dbname?sslmode=require`

**2. Deploy the app on Render**

1. Go to https://render.com, sign in with GitHub.
2. "New" → "Web Service" → select your repo.
3. Build command: `npm install`
4. Start command: `npm start`
5. Before deploying, add an environment variable:
   - Key: `DATABASE_URL`
   - Value: the Neon connection string from step 1
6. Click "Create Web Service".

That's it — the app detects `DATABASE_URL` automatically and switches to Postgres, so your budget, expenses, and uploaded documents all survive restarts, redeploys, and free-tier spin-downs. Neon's free tier doesn't pause or delete your data; it just wakes up in about a second if it's been idle.

> `data/*.json` and files under `uploads/` stay gitignored — they're only used for local development.
