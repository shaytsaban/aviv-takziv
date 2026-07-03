/**
 * שכבת נתונים פשוטה מבוססת קובץ JSON — ללא תלות בבינארי native,
 * כך שההתקנה (npm install) עובדת בכל סביבה (GitHub Actions, Render, Railway וכו').
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'takziv-aviv.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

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

function readData() {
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
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

module.exports = { readData, writeData, DATA_DIR, DB_PATH };
