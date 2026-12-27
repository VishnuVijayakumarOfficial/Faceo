import { supabase } from '../lib/supabase';
import { STORAGE_KEYS } from '../constants/storageKeys';

const readDeletedCache = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DELETED_EMPLOYEES);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeDeletedCache = (entries) => {
  try {
    localStorage.setItem(STORAGE_KEYS.DELETED_EMPLOYEES, JSON.stringify(entries.slice(-200)));
  } catch {
    // Ignore storage quota errors
  }
};

export const clearDeletedEmployeeCache = (emails = []) => {
  const lowerSet = new Set(emails.filter(Boolean).map((e) => e.trim().toLowerCase()));
  if (lowerSet.size === 0) return;
  const filtered = readDeletedCache().filter((entry) => !lowerSet.has(entry.email?.toLowerCase()));
  writeDeletedCache(filtered);
};

export const markEmployeeDeleted = (employee) => {
  if (!employee?.email) return;
  const entries = readDeletedCache();
  entries.push({
    email: employee.email.toLowerCase(),
    employee_id: employee.employee_id || '',
    deleted_at: new Date().toISOString(),
  });
  writeDeletedCache(entries);
};

export const isDuplicateKeyError = (error) =>
  error?.code === '23505' || (error?.message || '').toLowerCase().includes('duplicate key');

export const formatDuplicateEmployeeError = (error, crossAccount = false) => {
  const msg = (error?.message || '').toLowerCase();
  const suffix = crossAccount ? 'in another account' : 'for another user';
  if (msg.includes('email')) return `This email ID already exists ${suffix}.`;
  if (msg.includes('employee_id')) return `This Employee ID already exists ${suffix}.`;
  return `This email ID or Employee ID already exists ${suffix}.`;
};

export const bulkInsertEmployees = async (payloads, sourceRows = []) => {
  const { error } = await supabase.from('employees').insert(payloads);

  if (!error) {
    clearDeletedEmployeeCache(payloads.map((p) => p.email));
    return {
      inserted: payloads.length,
      failures: [],
    };
  }

  // Fallback to row-by-row inserts so non-conflicting rows still succeed
  let inserted = 0;
  const importedEmails = [];
  const failures = [];

  for (let i = 0; i < payloads.length; i += 1) {
    const item = payloads[i];
    const sourceRow = sourceRows[i] || { rowNum: i + 2 };
    const { error: rowErr } = await supabase.from('employees').insert([item]);

    if (!rowErr) {
      inserted += 1;
      importedEmails.push(item.email);
    } else {
      failures.push({
        rowNum: sourceRow.rowNum,
        name: item.name,
        email: item.email,
        reason: isDuplicateKeyError(rowErr)
          ? formatDuplicateEmployeeError(rowErr, true)
          : rowErr.message,
      });
    }
  }

  clearDeletedEmployeeCache(importedEmails);
  return { inserted, failures };
};
