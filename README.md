# Takziv Aviv (תקציבי אביב)

A personal budget management system — tracks an overall budget, logs expenses with supporting documents (invoices/receipts), and automatically calculates the remaining balance.

**Starting budget:** $1,650 for the period 2026-07-03 to 2026-09-30 (editable via the API).

## Tech stack

- **Backend:** Node.js + Express, data persisted to a JSON file (no database installation required), file uploads handled with Multer.
- **Frontend:** Plain HTML/CSS/JS (no build step), Hebrew RTL layout.

## Run locally

```bash
npm install
npm start
```

The app will be available at: `http://localhost:3000`

## Project structure

```
takziv-aviv/
├── server.js          # Express server + all API routes
├── db.js              # Data layer (JSON file)
├── public/            # Frontend files (index.html, styles.css, app.js)
├── data/               # Data file (created automatically, gitignored)
└── uploads/            # Uploaded documents (gitignored)
```

## API

| Method | Route | Description |
|---|---|---|
| GET | `/api/summary` | Total budget, total spent, remaining balance, percent used |
| PUT | `/api/budget` | Update the budget (amount/dates/name) |
| GET | `/api/expenses` | List all expenses |
| POST | `/api/expenses` | Create a new expense (multipart, includes a `document` file) |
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

> `data/*.json` and files under `uploads/` are excluded from git (see `.gitignore`), so every fresh clone of the repo starts with a clean budget by default.

## Deployment

Since this includes a real backend (Node.js), **GitHub Pages will not work** (it only serves static files). Recommended free hosting options:

- **[Render](https://render.com)** — connect your GitHub repo, choose "Web Service", set `npm install` as the build command and `npm start` as the start command.
- **[Railway](https://railway.app)** — connects directly to GitHub and auto-detects the Node.js project.

In both cases, add a **Persistent Disk / Volume** mounted on the `data/` and `uploads/` directories so your data isn't wiped on every redeploy.
