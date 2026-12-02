import { icon } from './icons.js';

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function clampStr(value, maxLen) {
  return String(value ?? '').trim().slice(0, maxLen);
}

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase().slice(0, 160);
}

export function normalizePhone(phone) {
  const cleaned = String(phone ?? '').replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return cleaned.slice(0, 24);
  }
  if (/^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^\d{11,15}$/.test(cleaned)) {
    return `+${cleaned}`.slice(0, 24);
  }
  return cleaned.slice(0, 24);
}

export function isValidDateString(value) {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsToIso(dobIso, months) {
  if (!isValidDateString(dobIso)) return getTodayIso();
  const [y, m, d] = dobIso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + Math.round(months), d));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function addWeeksToIso(dobIso, weeks) {
  if (!isValidDateString(dobIso)) return getTodayIso();
  const [y, m, d] = dobIso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + weeks * 7));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function calculateAgeMonths(dobIso, referenceIso = getTodayIso()) {
  if (!isValidDateString(dobIso) || !isValidDateString(referenceIso)) return 0;
  const dob = new Date(`${dobIso}T00:00:00Z`);
  const ref = new Date(`${referenceIso}T00:00:00Z`);
  const diffDays = Math.max(0, (ref.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24));
  return Math.min(60, Math.round((diffDays / 30.4375) * 10) / 10);
}

export function formatAgeLabel(dobIso) {
  if (!isValidDateString(dobIso)) return 'Age unavailable';
  const dob = new Date(`${dobIso}T00:00:00Z`);
  const today = new Date(`${getTodayIso()}T00:00:00Z`);
  const diffDays = Math.max(0, Math.floor((today.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24)));
  if (diffDays < 30) {
    return `${diffDays} day${diffDays === 1 ? '' : 's'}`;
  }
  const months = Math.floor(diffDays / 30.4375);
  if (months < 24) {
    const remDays = Math.floor(diffDays - months * 30.4375);
    return remDays > 0 ? `${months} mo ${remDays} d` : `${months} mo`;
  }
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  return remMonths > 0 ? `${years} yr ${remMonths} mo` : `${years} yr`;
}

export function inferVaccineStatus(dueDateIso, currentStatus) {
  if (currentStatus === 'completed') return 'completed';
  if (!isValidDateString(dueDateIso)) return currentStatus;
  const today = new Date(`${getTodayIso()}T00:00:00Z`).getTime();
  const due = new Date(`${dueDateIso}T00:00:00Z`).getTime();
  const diffDays = (due - today) / (1000 * 60 * 60 * 24);
  if (diffDays < -7) return 'overdue';
  if (diffDays <= 14) return 'due';
  return 'upcoming';
}

export function formatDisplayDate(iso) {
  if (!iso || !isValidDateString(iso)) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function validateNumberInRange(val, min, max) {
  return typeof val === 'number' && !Number.isNaN(val) && val >= min && val <= max;
}

export function renderResilientImage({ src, alt, className = '', fallbackLabel = '' }) {
  const safeSrc = escapeHtml(src);
  const safeAlt = escapeHtml(alt);
  const safeClass = escapeHtml(className);
  const safeFallback = escapeHtml(fallbackLabel || alt);

  return `
    <div class="relative overflow-hidden ${safeClass}" data-resilient-img-wrap>
      <img
        src="${safeSrc}"
        alt="${safeAlt}"
        referrerpolicy="no-referrer"
        class="w-full h-full object-cover"
        onerror="this.classList.add('hidden'); if(this.nextElementSibling){this.nextElementSibling.classList.remove('hidden'); this.nextElementSibling.classList.add('flex');}"
      />
      <div
        role="img"
        aria-label="${safeAlt}"
        class="hidden w-full h-full bg-gradient-to-br from-slate-100 to-teal-50 flex-col items-center justify-center p-4 text-center"
      >
        ${icon('baby', 'w-8 h-8 text-teal-700 mb-2')}
        <span class="text-xs font-medium text-slate-600">${safeFallback}</span>
      </div>
    </div>
  `;
}
