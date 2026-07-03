/**
 * File-backed storage (local JSON file + files on disk).
 * Good for local development. NOT persistent on hosts with ephemeral
 * filesystems (e.g. Render's free tier) — use storage/postgres-store.js there.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const DB_PATH = path.join(DATA_DIR, 'takziv-aviv.json');

const DEFAULT_DATA = {
  budget: {
    id: 1,
    name: 'תקציבי אביב',
    total_amount: 1650,
    currency: 'USD',
    start_date: '2026-07-03',
    end_date: '2026-09-30',
  },
  expenses: [],
  nextExpenseId: 1,
};

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readData() {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    writeData(DEFAULT_DATA);
    return structuredClone(DEFAULT_DATA);
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  try {
    return JSON.parse(raw);
  } catch {
    writeData(DEFAULT_DATA);
    return structuredClone(DEFAULT_DATA);
  }
}

function writeData(data) {
  ensureDirs();
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

async function init() {
  ensureDirs();
  readData(); // seeds default budget if missing
}

async function getSummary() {
  const data = readData();
  const totalSpent = data.expenses.reduce((sum, e) => sum + e.amount, 0);
  const remaining = data.budget.total_amount - totalSpent;
  const percentUsed = data.budget.total_amount > 0
    ? Math.min(100, (totalSpent / data.budget.total_amount) * 100)
    : 0;
  return { budget: data.budget, totalSpent, remaining, percentUsed };
}

async function updateBudget(patch) {
  const data = readData();
  data.budget = {
    ...data.budget,
    name: patch.name ?? data.budget.name,
    total_amount: patch.total_amount != null ? Number(patch.total_amount) : data.budget.total_amount,
    currency: patch.currency ?? data.budget.currency,
    start_date: patch.start_date ?? data.budget.start_date,
    end_date: patch.end_date ?? data.budget.end_date,
  };
  writeData(data);
  return data.budget;
}

async function listExpenses() {
  const data = readData();
  return [...data.expenses]
    .sort((a, b) => (a.expense_date === b.expense_date ? b.id - a.id : (a.expense_date < b.expense_date ? 1 : -1)))
    .map(stripInternal);
}

function stripInternal(expense) {
  // Never leak the on-disk filename to the client; documents are served via /api/expenses/:id/document
  const { document_filename, ...rest } = expense;
  return { ...rest, has_document: Boolean(document_filename) };
}

async function createExpense({ description, category, amount, expense_date, notes, file }) {
  ensureDirs();
  const data = readData();

  let document_filename = null;
  let document_original_name = null;
  let document_mime_type = null;

  if (file) {
    const crypto = require('crypto');
    const ext = path.extname(file.originalname).slice(0, 10).replace(/[^a-zA-Z0-9.]/g, '');
    document_filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, document_filename), file.buffer);
    document_original_name = file.originalname;
    document_mime_type = file.mimetype;
  }

  const newExpense = {
    id: data.nextExpenseId,
    description,
    category: category || null,
    amount,
    expense_date,
    document_filename,
    document_original_name,
    document_mime_type,
    notes: notes || null,
    created_at: new Date().toISOString(),
  };

  data.expenses.push(newExpense);
  data.nextExpenseId += 1;
  writeData(data);

  return stripInternal(newExpense);
}

async function deleteExpense(id) {
  const data = readData();
  const idx = data.expenses.findIndex((e) => e.id === Number(id));
  if (idx === -1) return false;

  const [removed] = data.expenses.splice(idx, 1);
  if (removed.document_filename) {
    const filePath = path.join(UPLOADS_DIR, removed.document_filename);
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (err) {
      // Don't let a file-cleanup failure block deleting the expense record itself.
      console.warn(`תקציבי אביב: לא ניתן היה למחוק את הקובץ ${filePath}:`, err.message);
    }
  }
  writeData(data);
  return true;
}

async function getExpenseDocument(id) {
  const data = readData();
  const expense = data.expenses.find((e) => e.id === Number(id));
  if (!expense || !expense.document_filename) return null;

  const filePath = path.join(UPLOADS_DIR, expense.document_filename);
  if (!fs.existsSync(filePath)) return null;

  return {
    buffer: fs.readFileSync(filePath),
    mimeType: expense.document_mime_type || 'application/octet-stream',
    originalName: expense.document_original_name || 'document',
  };
}

module.exports = {
  kind: 'file',
  init,
  getSummary,
  updateBudget,
  listExpenses,
  createExpense,
  deleteExpense,
  getExpenseDocument,
};
