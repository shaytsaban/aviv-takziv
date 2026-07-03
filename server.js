/**
 * תקציבי אביב — Server
 * Express + storage abstraction (JSON file locally / Postgres in production)
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const store = require('./storage');

// ---------- Multer (in-memory; the storage layer decides where bytes go) ----------
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) return cb(null, true);
    cb(new Error('סוג קובץ לא נתמך. יש להעלות PDF או תמונה (PNG/JPG/WEBP).'));
  },
});

// ---------- App ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// GET /api/summary — budget + spent + remaining
app.get('/api/summary', async (req, res) => {
  try {
    res.json(await store.getSummary());
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// PUT /api/budget — update total amount / dates / name
app.put('/api/budget', async (req, res) => {
  try {
    res.json(await store.updateBudget(req.body));
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// GET /api/expenses — list all, newest first
app.get('/api/expenses', async (req, res) => {
  try {
    res.json(await store.listExpenses());
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// POST /api/expenses — create a new expense, with optional supporting document
app.post('/api/expenses', upload.single('document'), async (req, res) => {
  try {
    const { description, category, amount, expense_date, notes } = req.body;

    if (!description || !amount || !expense_date) {
      return res.status(400).json({ error: 'יש למלא תיאור, סכום ותאריך.' });
    }

    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: 'סכום לא תקין.' });
    }

    const created = await store.createExpense({
      description,
      category,
      amount: amountNum,
      expense_date,
      notes,
      file: req.file || null,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// GET /api/expenses/:id/document — stream back the supporting document
app.get('/api/expenses/:id/document', async (req, res) => {
  try {
    const doc = await store.getExpenseDocument(req.params.id);
    if (!doc) return res.status(404).json({ error: 'מסמך לא נמצא.' });

    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.originalName)}"`);
    res.send(doc.buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// DELETE /api/expenses/:id
app.delete('/api/expenses/:id', async (req, res) => {
  try {
    const ok = await store.deleteExpense(req.params.id);
    if (!ok) return res.status(404).json({ error: 'הוצאה לא נמצאה.' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// Error handler (e.g. multer file-type errors)
app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'שגיאה לא צפויה.' });
  }
  next();
});

const PORT = process.env.PORT || 3000;

store.init()
  .then(() => {
    console.log(`אחסון פעיל: ${store.kind === 'postgres' ? 'Postgres (קבוע)' : 'קובץ מקומי'}`);
    app.listen(PORT, () => {
      console.log(`תקציבי אביב פועלת על http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('שגיאה באתחול האחסון:', err);
    process.exit(1);
  });
