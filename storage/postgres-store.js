/**
 * Postgres-backed storage (e.g. a free Neon database).
 * Everything — including uploaded documents — lives in the database,
 * so data survives restarts/redeploys on hosts with an ephemeral
 * filesystem (like Render's free tier).
 */

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const DEFAULT_BUDGET = {
  name: 'תקציבי אביב',
  total_amount: 1650,
  currency: 'USD',
  start_date: '2026-07-03',
  end_date: '2026-09-30',
};

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS budget (
      id INTEGER PRIMARY KEY DEFAULT 1,
      name TEXT NOT NULL,
      total_amount NUMERIC NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      start_date DATE NOT NULL,
      end_date DATE NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      description TEXT NOT NULL,
      category TEXT,
      amount NUMERIC NOT NULL,
      expense_date DATE NOT NULL,
      document_data BYTEA,
      document_original_name TEXT,
      document_mime_type TEXT,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const { rows } = await pool.query('SELECT id FROM budget WHERE id = 1');
  if (rows.length === 0) {
    await pool.query(
      `INSERT INTO budget (id, name, total_amount, currency, start_date, end_date)
       VALUES (1, $1, $2, $3, $4, $5)`,
      [DEFAULT_BUDGET.name, DEFAULT_BUDGET.total_amount, DEFAULT_BUDGET.currency, DEFAULT_BUDGET.start_date, DEFAULT_BUDGET.end_date]
    );
  }
}

function toBudgetJson(row) {
  return {
    id: row.id,
    name: row.name,
    total_amount: Number(row.total_amount),
    currency: row.currency,
    start_date: toIsoDate(row.start_date),
    end_date: toIsoDate(row.end_date),
  };
}

function toIsoDate(d) {
  if (typeof d === 'string') return d;
  return d.toISOString().slice(0, 10);
}

function toExpenseJson(row) {
  return {
    id: row.id,
    description: row.description,
    category: row.category,
    amount: Number(row.amount),
    expense_date: toIsoDate(row.expense_date),
    document_original_name: row.document_original_name,
    has_document: row.document_data !== null,
    notes: row.notes,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

async function getSummary() {
  const { rows } = await pool.query('SELECT * FROM budget WHERE id = 1');
  const budget = toBudgetJson(rows[0]);

  const spentResult = await pool.query('SELECT COALESCE(SUM(amount), 0) AS total_spent FROM expenses');
  const totalSpent = Number(spentResult.rows[0].total_spent);
  const remaining = budget.total_amount - totalSpent;
  const percentUsed = budget.total_amount > 0 ? Math.min(100, (totalSpent / budget.total_amount) * 100) : 0;

  return { budget, totalSpent, remaining, percentUsed };
}

async function updateBudget(patch) {
  const current = await pool.query('SELECT * FROM budget WHERE id = 1');
  const cur = toBudgetJson(current.rows[0]);

  const next = {
    name: patch.name ?? cur.name,
    total_amount: patch.total_amount != null ? Number(patch.total_amount) : cur.total_amount,
    currency: patch.currency ?? cur.currency,
    start_date: patch.start_date ?? cur.start_date,
    end_date: patch.end_date ?? cur.end_date,
  };

  const { rows } = await pool.query(
    `UPDATE budget SET name = $1, total_amount = $2, currency = $3, start_date = $4, end_date = $5
     WHERE id = 1 RETURNING *`,
    [next.name, next.total_amount, next.currency, next.start_date, next.end_date]
  );
  return toBudgetJson(rows[0]);
}

async function listExpenses() {
  const { rows } = await pool.query(
    `SELECT id, description, category, amount, expense_date, document_original_name,
            (document_data IS NOT NULL) AS has_document_flag, notes, created_at
     FROM expenses ORDER BY expense_date DESC, id DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    description: row.description,
    category: row.category,
    amount: Number(row.amount),
    expense_date: toIsoDate(row.expense_date),
    document_original_name: row.document_original_name,
    has_document: row.has_document_flag,
    notes: row.notes,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  }));
}

async function createExpense({ description, category, amount, expense_date, notes, file }) {
  const { rows } = await pool.query(
    `INSERT INTO expenses (description, category, amount, expense_date, document_data, document_original_name, document_mime_type, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, description, category, amount, expense_date, document_original_name, (document_data IS NOT NULL) AS has_document_flag, notes, created_at`,
    [
      description,
      category || null,
      amount,
      expense_date,
      file ? file.buffer : null,
      file ? file.originalname : null,
      file ? file.mimetype : null,
      notes || null,
    ]
  );
  const row = rows[0];
  return {
    id: row.id,
    description: row.description,
    category: row.category,
    amount: Number(row.amount),
    expense_date: toIsoDate(row.expense_date),
    document_original_name: row.document_original_name,
    has_document: row.has_document_flag,
    notes: row.notes,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

async function deleteExpense(id) {
  const { rowCount } = await pool.query('DELETE FROM expenses WHERE id = $1', [id]);
  return rowCount > 0;
}

async function getExpenseDocument(id) {
  const { rows } = await pool.query(
    'SELECT document_data, document_mime_type, document_original_name FROM expenses WHERE id = $1',
    [id]
  );
  if (rows.length === 0 || rows[0].document_data === null) return null;
  return {
    buffer: rows[0].document_data,
    mimeType: rows[0].document_mime_type || 'application/octet-stream',
    originalName: rows[0].document_original_name || 'document',
  };
}

module.exports = {
  kind: 'postgres',
  init,
  getSummary,
  updateBudget,
  listExpenses,
  createExpense,
  deleteExpense,
  getExpenseDocument,
};
