// ---------- identifiers (mirror the DB normalisers in Phase 1) ----------
export function normalizePhone(raw) {
  const v = String(raw ?? '').replace(/[\s\-().]/g, '');
  if (/^0[79]\d{8}$/.test(v)) return '+251' + v.slice(1);
  if (/^[79]\d{8}$/.test(v)) return '+251' + v;
  if (/^251[79]\d{8}$/.test(v)) return '+' + v;
  if (/^00[1-9]/.test(v)) return '+' + v.slice(2);
  return v;
}
export const isValidPhone = (p) => /^\+[1-9]\d{7,14}$/.test(p);
export const normalizePassport = (raw) => String(raw ?? '').replace(/[\s-]/g, '').toUpperCase();
export const isValidPassport = (p) => /^[A-Z0-9]{6,15}$/.test(p);
export const isValidName = (n) => /^\p{L}[\p{L}\s'.\-]{1,119}$/u.test(n);

// ---------- dates (ISO yyyy-mm-dd strings, no timezone surprises) ----------
const pad = (n) => String(n).padStart(2, '0');
const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
};
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export const isISODate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
export const todayISO = () => new Date().toLocaleDateString('en-CA');

// Same semantics as Postgres `date + interval 'n months'` (clamps to month end).
export function addMonthsISO(iso, n) {
  const { y, m, d } = parseISO(iso);
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}

// Largest k such that from + k months <= to  (never negative).
export function wholeMonthsBetween(from, to) {
  const a = parseISO(from);
  const b = parseISO(to);
  let k = (b.y - a.y) * 12 + (b.m - a.m) + 1;
  while (k > 0 && addMonthsISO(from, k) > to) k--;
  return Math.max(k, 0);
}

export function fmtDate(iso, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'am' ? 'am-ET' : 'en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC', calendar: 'gregory',
    }).format(new Date(`${iso}T00:00:00Z`));
  } catch {
    return iso;
  }
}

// ---------- numbers / files ----------
export const formatETB = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(n) || 0);
export const seatsLeft = (batch) => Math.max((batch?.total_seats ?? 0) - (batch?.booked_seats ?? 0), 0);

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const EXT_BY_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
export const formatBytes = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
