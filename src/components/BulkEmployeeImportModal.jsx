import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import PaginationFooter from './PaginationFooter';

const normalizeHeader = (key = '') =>
  String(key)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const HEADER_ALIASES = {
  name: ['name', 'full_name', 'employee_name', 'emp_name'],
  email: ['email', 'email_id', 'email_address', 'work_email'],
  employee_id: ['employee_id', 'emp_id', 'id', 'staff_id', 'employee_code', 'emp_code', 'code'],
  department: ['department', 'dept', 'team'],
  designation: ['designation', 'role', 'title', 'job_title', 'position'],
  password: ['password', 'pass', 'default_password', 'pwd'],
  attendance_start_time: [
    'attendance_start_time',
    'start_time',
    'shift_start',
    'login_start',
    'check_in_start',
    'from_time',
  ],
  attendance_end_time: [
    'attendance_end_time',
    'end_time',
    'shift_end',
    'login_end',
    'check_in_end',
    'to_time',
  ],
};

const pad2 = (n) => String(n).padStart(2, '0');

const normalizeTime = (value, fallback) => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }

  // Excel stores time cells as fractions of a day (e.g. 0.375 = 09:00)
  if (typeof value === 'number' && Number.isFinite(value)) {
    const totalSeconds = Math.round((value % 1) * 86400);
    const hrs = Math.floor(totalSeconds / 3600) % 24;
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
  }

  const str = String(value).trim();
  const ampmMatch = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hrs = Number(ampmMatch[1]);
    const mins = Number(ampmMatch[2]);
    const secs = Number(ampmMatch[3] || 0);
    const period = ampmMatch[4].toUpperCase();
    if (period === 'PM' && hrs < 12) hrs += 12;
    if (period === 'AM' && hrs === 12) hrs = 0;
    if (hrs >= 0 && hrs <= 23 && mins >= 0 && mins <= 59) {
      return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
    }
  }

  const timeMatch = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (timeMatch) {
    const hrs = Number(timeMatch[1]);
    const mins = Number(timeMatch[2]);
    const secs = Number(timeMatch[3] || 0);
    if (hrs >= 0 && hrs <= 23 && mins >= 0 && mins <= 59) {
      return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
    }
  }

  return fallback;
};

const extractField = (normalizedRow, field) => {
  const aliases = HEADER_ALIASES[field] || [field];
  for (const alias of aliases) {
    if (Object.prototype.hasOwnProperty.call(normalizedRow, alias)) {
      return normalizedRow[alias];
    }
  }
  return '';
};

const BulkEmployeeImportModal = ({ isOpen, onClose, existingEmployees = [], adminId, onImported }) => {
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [parsedRows, setParsedRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPageSize, setPreviewPageSize] = useState(10);

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setParsedRows([]);
    setImportSummary(null);
    setPreviewPage(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        name: 'Aarav Sharma',
        email: 'aarav.sharma@company.com',
        employee_id: 'EMP-101',
        department: 'Engineering',
        designation: 'Frontend Developer',
        password: 'ChangeMe@101',
        attendance_start_time: '09:00',
        attendance_end_time: '17:00',
      },
      {
        name: 'Diya Patel',
        email: 'diya.patel@company.com',
        employee_id: 'EMP-102',
        department: 'UI/UX Design',
        designation: 'Product Designer',
        password: 'ChangeMe@102',
        attendance_start_time: '10:00',
        attendance_end_time: '18:00',
      },
    ];
    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    worksheet['!cols'] = [
      { wch: 20 },
      { wch: 28 },
      { wch: 14 },
      { wch: 18 },
      { wch: 22 },
      { wch: 16 },
      { wch: 22 },
      { wch: 22 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Employees');
    XLSX.writeFile(workbook, 'employee_bulk_import_template.xlsx');
    toast.success('Sample Excel template downloaded!');
  };

  const processFile = async (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      toast.error('Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        toast.error('No sheet found in the uploaded file.');
        return;
      }

      const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
      if (!rawRows.length) {
        toast.error('The uploaded file has no employee rows.');
        return;
      }

      const existingEmails = new Set(
        existingEmployees.map((e) => e.email?.trim().toLowerCase()).filter(Boolean)
      );
      const existingIds = new Set(
        existingEmployees.map((e) => e.employee_id?.trim().toLowerCase()).filter(Boolean)
      );
      const seenEmails = new Set();
      const seenIds = new Set();

      const validated = rawRows.map((raw, index) => {
        const normalized = {};
        Object.keys(raw).forEach((k) => {
          normalized[normalizeHeader(k)] = raw[k];
        });

        const name = String(extractField(normalized, 'name') ?? '').trim();
        const email = String(extractField(normalized, 'email') ?? '').trim();
        const employee_id = String(extractField(normalized, 'employee_id') ?? '').trim();
        const department = String(extractField(normalized, 'department') ?? '').trim();
        const designation = String(extractField(normalized, 'designation') ?? '').trim();
        const password = String(extractField(normalized, 'password') ?? '').trim();
        const attendance_start_time = normalizeTime(
          extractField(normalized, 'attendance_start_time'),
          '09:00:00'
        );
        const attendance_end_time = normalizeTime(
          extractField(normalized, 'attendance_end_time'),
          '17:00:00'
        );

        const errors = [];
        if (!name) errors.push('Missing name');
        if (!employee_id) errors.push('Missing employee_id');
        if (!email) {
          errors.push('Missing email');
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push('Invalid email');
        }
        if (!department) errors.push('Missing department');
        if (!designation) errors.push('Missing designation');
        if (!password) errors.push('Missing password');

        const emailKey = email.toLowerCase();
        const idKey = employee_id.toLowerCase();

        if (emailKey && existingEmails.has(emailKey)) {
          errors.push('Email already exists');
        } else if (emailKey && seenEmails.has(emailKey)) {
          errors.push('Duplicate email in file');
        }

        if (idKey && existingIds.has(idKey)) {
          errors.push('Employee ID already exists');
        } else if (idKey && seenIds.has(idKey)) {
          errors.push('Duplicate ID in file');
        }

        if (emailKey) seenEmails.add(emailKey);
        if (idKey) seenIds.add(idKey);

        return {
          rowNum: index + 2,
          name,
          email,
          employee_id,
          department,
          designation,
          password,
          attendance_start_time,
          attendance_end_time,
          errors,
          isValid: errors.length === 0,
        };
      });

      setFileName(file.name);
      setParsedRows(validated);
      setImportSummary(null);
      setPreviewPage(1);
    } catch (err) {
      console.error('Excel parse error:', err);
      toast.error(`Could not read file: ${err.message}`);
    }
  };

  const validRows = parsedRows.filter((r) => r.isValid);
  const invalidRows = parsedRows.filter((r) => !r.isValid);

  const handleImport = async () => {
    if (validRows.length === 0) {
      toast.error('No valid rows available to import.');
      return;
    }

    setImporting(true);
    setImportSummary(null);

    const payloads = validRows.map((row) => ({
      id: crypto.randomUUID(),
      admin_id: adminId || null,
      name: row.name,
      email: row.email,
      employee_id: row.employee_id,
      department: row.department,
      designation: row.designation,
      password: row.password,
      attendance_start_time: row.attendance_start_time,
      attendance_end_time: row.attendance_end_time,
    }));

    const clearDeletedCache = (importedEmails) => {
      if (!importedEmails.length) return;
      try {
        const lowerSet = new Set(importedEmails.map((e) => e.toLowerCase()));
        const raw = localStorage.getItem('farai_deleted_employees_v1');
        const deleted = raw ? JSON.parse(raw) : [];
        const filtered = deleted.filter((d) => !lowerSet.has(d.email?.toLowerCase()));
        localStorage.setItem('farai_deleted_employees_v1', JSON.stringify(filtered));
      } catch {
        // Ignore storage errors
      }
    };

    try {
      const { error } = await supabase.from('employees').insert(payloads);

      if (!error) {
        clearDeletedCache(payloads.map((p) => p.email));
        setImportSummary({
          inserted: payloads.length,
          failed: invalidRows.length,
          failures: [],
        });
        toast.success(`Imported ${payloads.length} employee${payloads.length === 1 ? '' : 's'} successfully!`);
        onImported?.();
      } else {
        // Fallback: insert row by row so valid non-conflicting rows still succeed
        let insertedCount = 0;
        const importedEmails = [];
        const failures = [];

        for (let i = 0; i < payloads.length; i += 1) {
          const item = payloads[i];
          const sourceRow = validRows[i];
          const { error: rowErr } = await supabase.from('employees').insert([item]);
          if (!rowErr) {
            insertedCount += 1;
            importedEmails.push(item.email);
          } else {
            const msg = (rowErr.message || '').toLowerCase();
            const reason =
              rowErr.code === '23505' || msg.includes('duplicate key')
                ? msg.includes('email')
                  ? 'Email already exists in another account'
                  : 'Employee ID already exists in another account'
                : rowErr.message;
            failures.push({ rowNum: sourceRow.rowNum, name: item.name, email: item.email, reason });
          }
        }

        clearDeletedCache(importedEmails);
        setImportSummary({
          inserted: insertedCount,
          failed: invalidRows.length + failures.length,
          failures,
        });

        if (insertedCount > 0) {
          toast.success(`Imported ${insertedCount} employee${insertedCount === 1 ? '' : 's'} (${failures.length} skipped).`);
          onImported?.();
        } else {
          toast.error('No employees were imported. Please review the row errors.');
        }
      }
    } catch (err) {
      toast.error(`Bulk import failed: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(parsedRows.length / previewPageSize));
  const safePage = Math.min(previewPage, totalPages);
  const visibleRows = parsedRows.slice((safePage - 1) * previewPageSize, safePage * previewPageSize);

  return (
    <div className="app-modal-backdrop">
      <div
        className="app-surface w-100 p-4 p-md-5"
        style={{ maxWidth: '960px', maxHeight: '92vh', overflowY: 'auto' }}
      >
        {/* Header */}
        <div className="d-flex justify-content-between align-items-start gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1 text-theme-primary d-flex align-items-center gap-2">
              <i className="bi bi-file-earmark-spreadsheet text-brand"></i>
              <span>Bulk Import Employees (Excel / CSV)</span>
            </h4>
            <p className="small text-theme-muted mb-0">
              Upload an Excel or CSV file to add multiple employees to your team in one step
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="btn app-btn-outline btn-sm rounded-circle flex-shrink-0"
            style={{ width: '36px', height: '36px' }}
          >
            <i className="bi bi-x-lg"></i>
          </button>
        </div>

        {/* Template & Upload Dropzone */}
        <div
          className="app-surface-soft p-4 mb-4 text-center"
          style={{
            borderRadius: '16px',
            border: `2px dashed ${isDragging ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
            backgroundColor: isDragging ? 'var(--brand-soft)' : 'var(--bg-surface-soft)',
            transition: 'all 0.15s ease',
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const droppedFile = e.dataTransfer.files?.[0];
            if (droppedFile) processFile(droppedFile);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="d-none"
            onChange={(e) => processFile(e.target.files?.[0])}
          />
          <div
            className="rounded-circle d-inline-flex align-items-center justify-content-center mb-2"
            style={{
              width: '52px',
              height: '52px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary)',
            }}
          >
            <i className="bi bi-cloud-arrow-up fs-4"></i>
          </div>
          <div className="fw-semibold text-theme-primary mb-1">
            {fileName ? `Loaded: ${fileName}` : 'Drag & drop your Excel / CSV file here'}
          </div>
          <p className="small text-theme-muted mb-3">
            Required columns: <code>name</code>, <code>email</code>, <code>employee_id</code>, <code>department</code>,{' '}
            <code>designation</code>, <code>password</code> (optional: <code>attendance_start_time</code>,{' '}
            <code>attendance_end_time</code> — defaults to 09:00–17:00)
          </p>
          <div className="d-flex flex-wrap justify-content-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="btn app-btn-primary btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
            >
              <i className="bi bi-upload"></i>
              <span>{fileName ? 'Choose Different File' : 'Select Excel / CSV File'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="btn app-btn-outline btn-sm px-3 py-2 d-inline-flex align-items-center gap-2"
            >
              <i className="bi bi-download"></i>
              <span>Download Sample Template</span>
            </button>
            {parsedRows.length > 0 && (
              <button
                type="button"
                onClick={resetState}
                disabled={importing}
                className="btn app-btn-outline btn-sm px-3 py-2"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Import Result Banner */}
        {importSummary && (
          <div
            className="p-3 rounded-3 mb-4 small"
            style={{
              backgroundColor: importSummary.inserted > 0 ? 'var(--brand-accent-soft)' : 'var(--danger-soft)',
              color: importSummary.inserted > 0 ? 'var(--brand-accent)' : 'var(--danger)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="fw-semibold d-flex align-items-center gap-2">
              <i className={`bi ${importSummary.inserted > 0 ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}`}></i>
              <span>
                Import complete: <strong>{importSummary.inserted}</strong> added
                {importSummary.failed > 0 ? `, ${importSummary.failed} skipped` : ''}.
              </span>
            </div>
            {importSummary.failures?.length > 0 && (
              <ul className="mb-0 mt-2 ps-3 text-theme-primary">
                {importSummary.failures.map((f) => (
                  <li key={`${f.rowNum}-${f.email}`}>
                    Row {f.rowNum} ({f.name} / {f.email}): {f.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Validation Summary + Preview Table */}
        {parsedRows.length > 0 && (
          <>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
              <span
                className="badge rounded-pill px-3 py-2"
                style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }}
              >
                Total Rows: {parsedRows.length}
              </span>
              <span className="badge rounded-pill app-badge-success px-3 py-2">
                <i className="bi bi-check-circle me-1"></i>
                Ready to Import: {validRows.length}
              </span>
              {invalidRows.length > 0 && (
                <span className="badge rounded-pill app-badge-danger px-3 py-2">
                  <i className="bi bi-exclamation-circle me-1"></i>
                  Skipped / Errors: {invalidRows.length}
                </span>
              )}
            </div>

            <div className="app-surface overflow-hidden mb-4">
              <div className="table-responsive">
                <table className="table app-table align-middle mb-0 small">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Employee</th>
                      <th>ID</th>
                      <th>Dept / Role</th>
                      <th>Shift</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.rowNum}>
                        <td className="text-theme-muted">#{row.rowNum}</td>
                        <td>
                          <div className="fw-semibold text-theme-primary">{row.name || '—'}</div>
                          <div className="text-theme-muted">{row.email || '—'}</div>
                        </td>
                        <td>{row.employee_id || '—'}</td>
                        <td>
                          <div className="text-theme-primary">{row.department || '—'}</div>
                          <div className="text-theme-muted">{row.designation || '—'}</div>
                        </td>
                        <td className="text-theme-secondary">
                          {row.attendance_start_time.slice(0, 5)} – {row.attendance_end_time.slice(0, 5)}
                        </td>
                        <td>
                          {row.isValid ? (
                            <span className="badge rounded-pill app-badge-success px-2 py-1">
                              <i className="bi bi-check2 me-1"></i>Ready
                            </span>
                          ) : (
                            <span
                              className="badge rounded-pill app-badge-danger px-2 py-1 text-start"
                              style={{ whiteSpace: 'normal', lineHeight: 1.3 }}
                            >
                              {row.errors.join(', ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationFooter
                totalItems={parsedRows.length}
                currentPage={safePage}
                pageSize={previewPageSize}
                onPageChange={setPreviewPage}
                onPageSizeChange={(size) => {
                  setPreviewPageSize(size);
                  setPreviewPage(1);
                }}
                itemLabel="rows"
                selectId="bulk-import-page-size"
              />
            </div>
          </>
        )}

        {/* Footer Actions */}
        <div className="d-flex justify-content-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="btn app-btn-outline px-4 py-2"
          >
            {importSummary?.inserted > 0 ? 'Done' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={importing || validRows.length === 0 || !!importSummary}
            className="btn app-btn-primary px-4 py-2 d-inline-flex align-items-center gap-2"
          >
            {importing ? (
              <>
                <span className="spinner-border spinner-border-sm" role="status"></span>
                <span>Importing...</span>
              </>
            ) : (
              <>
                <i className="bi bi-person-plus-fill"></i>
                <span>
                  Import {validRows.length > 0 ? `${validRows.length} ` : ''}Employee{validRows.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BulkEmployeeImportModal;
