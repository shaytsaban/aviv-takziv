/**
 * תקציבי אביב — Server
 * Express + JSON file store + multer (העלאת מסמכים מבססים)
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { readData, writeData, DATA_DIR } = require('./db');

const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- Multer (file uploads) ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(8).toString('hex');
    const safeExt = path.extname(file.originalname).slice(0, 10).replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `${Date.now()}-${unique}${safeExt}`);
  },
});

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
]);

const upload = multer({
  storage,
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
app.use('/uploads', express.static(UPLOADS_DIR));

// GET /api/summary — budget + spent + remaining
app.get('/api/summary', (req, res) => {
  const data = readData();
  const totalSpent = data.expenses.reduce((sum, e) => sum + e.amount, 0);
  const remaining = data.budget.total_amount - totalSpent;
  const percentUsed = data.budget.total_amount > 0
    ? Math.min(100, (totalSpent / data.budget.total_amount) * 100)
    : 0;

  res.json({
    budget: data.budget,
    totalSpent,
    remaining,
    percentUsed,
  });
});

// PUT /api/budget — update total amount / dates / name
app.put('/api/budget', (req, res) => {
  const data = readData();
  const { name, total_amount, currency, start_date, end_date } = req.body;

  data.budget = {
    ...data.budget,
    name: name ?? data.budget.name,
    total_amount: total_amount != null ? Number(total_amount) : data.budget.total_amount,
    currency: currency ?? data.budget.currency,
    start_date: start_date ?? data.budget.start_date,
    end_date: end_date ?? data.budget.end_date,
  };

  writeData(data);
  res.json(data.budget);
});

// GET /api/expenses — list all, newest first
app.get('/api/expenses', (req, res) => {
  const data = readData();
  const sorted = [...data.expenses].sort((a, b) => {
    if (a.expense_date === b.expense_date) return b.id - a.id;
    return a.expense_date < b.expense_date ? 1 : -1;
  });
  res.json(sorted);
});

// POST /api/expenses — create a new expense, with optional supporting document
app.post('/api/expenses', upload.single('document'), (req, res) => {
  try {
    const { description, category, amount, expense_date, notes } = req.body;

    if (!description || !amount || !expense_date) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'יש למלא תיאור, סכום ותאריך.' });
    }

    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'סכום לא תקין.' });
    }

    const data = readData();
    const newExpense = {
      id: data.nextExpenseId,
      description,
      category: category || null,
      amount: amountNum,
      expense_date,
      document_filename: req.file ? req.file.filename : null,
      document_original_name: req.file ? req.file.originalname : null,
      notes: notes || null,
      created_at: new Date().toISOString(),
    };

    data.expenses.push(newExpense);
    data.nextExpenseId += 1;
    writeData(data);

    res.status(201).json(newExpense);
  } catch (err) {
    res.status(500).json({ error: err.message || 'שגיאה בשרת.' });
  }
});

// DELETE /api/expenses/:id
app.delete('/api/expenses/:id', (req, res) => {
  const data = readData();
  const id = Number(req.params.id);
  const idx = data.expenses.findIndex((e) => e.id === id);

  if (idx === -1) return res.status(404).json({ error: 'הוצאה לא נמצאה.' });

  const [removed] = data.expenses.splice(idx, 1);
  if (removed.document_filename) {
    const filePath = path.join(UPLOADS_DIR, removed.document_filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  writeData(data);
  res.json({ ok: true });
});

// Error handler (e.g. multer file-type errors)
app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'שגיאה לא צפויה.' });
  }
  next();
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`תקציבי אביב פועלת על http://localhost:${PORT}`);
});
