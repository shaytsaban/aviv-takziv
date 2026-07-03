const currencyFormatters = {};
function formatMoney(amount, currency) {
  const key = currency || 'USD';
  if (!currencyFormatters[key]) {
    currencyFormatters[key] = new Intl.NumberFormat('he-IL', {
      style: 'currency',
      currency: key,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return currencyFormatters[key].format(amount);
}

function formatDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}`;
}

async function loadSummary() {
  const res = await fetch('/api/summary');
  const data = await res.json();
  const { budget, totalSpent, remaining, percentUsed } = data;

  document.getElementById('stat-total').textContent = formatMoney(budget.total_amount, budget.currency);
  document.getElementById('stat-spent').textContent = formatMoney(totalSpent, budget.currency);
  document.getElementById('stat-remaining').textContent = formatMoney(remaining, budget.currency);

  document.getElementById('masthead-period').querySelector('.period-dates').textContent =
    `${formatDate(budget.start_date)} – ${formatDate(budget.end_date)}`;

  const fill = document.getElementById('progress-fill');
  fill.style.width = `${percentUsed}%`;
  fill.classList.remove('warn', 'danger');
  if (percentUsed >= 100) fill.classList.add('danger');
  else if (percentUsed >= 80) fill.classList.add('warn');

  document.getElementById('progress-percent-label').textContent = `${percentUsed.toFixed(1)}% נוצל`;
  document.getElementById('progress-range-label').textContent =
    `${formatMoney(totalSpent, budget.currency)} מתוך ${formatMoney(budget.total_amount, budget.currency)}`;
}

function docIcon(name) {
  if (!name) return '📎';
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'pdf') return '📄';
  return '🖼️';
}

async function loadExpenses() {
  const res = await fetch('/api/expenses');
  const expenses = await res.json();
  const tbody = document.getElementById('expense-tbody');
  tbody.innerHTML = '';

  if (expenses.length === 0) {
    tbody.innerHTML = '<tr class="empty-row"><td colspan="7">עדיין לא נרשמו הוצאות</td></tr>';
    return;
  }

  for (const exp of expenses) {
    const tr = document.createElement('tr');

    const docCell = exp.document_filename
      ? `<a class="doc-link" href="/uploads/${exp.document_filename}" target="_blank" rel="noopener">
           ${docIcon(exp.document_original_name)} צפייה
         </a>`
      : `<span class="no-doc">—</span>`;

    tr.innerHTML = `
      <td>${formatDate(exp.expense_date)}</td>
      <td>${escapeHtml(exp.description)}</td>
      <td>${exp.category ? `<span class="category-pill">${escapeHtml(exp.category)}</span>` : ''}</td>
      <td class="amount-cell">${formatMoney(exp.amount, 'USD')}</td>
      <td>${docCell}</td>
      <td class="notes-cell">${exp.notes ? escapeHtml(exp.notes) : ''}</td>
      <td><button class="delete-btn" data-id="${exp.id}">מחיקה</button></td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('.delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('למחוק הוצאה זו?')) return;
      await fetch(`/api/expenses/${btn.dataset.id}`, { method: 'DELETE' });
      await Promise.all([loadExpenses(), loadSummary()]);
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function setFormMessage(text, type) {
  const el = document.getElementById('form-message');
  el.textContent = text;
  el.className = `form-message ${type || ''}`;
}

document.getElementById('expense-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  setFormMessage('שומר…', '');

  try {
    const formData = new FormData(form);
    const res = await fetch('/api/expenses', { method: 'POST', body: formData });
    const result = await res.json();

    if (!res.ok) {
      setFormMessage(result.error || 'שגיאה בשמירה', 'error');
    } else {
      setFormMessage('ההוצאה נרשמה בהצלחה ✓', 'success');
      form.reset();
      await Promise.all([loadExpenses(), loadSummary()]);
      setTimeout(() => setFormMessage('', ''), 3000);
    }
  } catch (err) {
    setFormMessage('שגיאת רשת — נסה שוב', 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

// Default the date field to today
const dateInput = document.getElementById('expense_date');
dateInput.value = new Date().toISOString().slice(0, 10);

// Initial load
Promise.all([loadSummary(), loadExpenses()]);
