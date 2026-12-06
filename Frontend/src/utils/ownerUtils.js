import { timeLabel } from '../api/catalog.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const cx = (...values) => values.filter(Boolean).join(' ');

export const egp = (n) => `EGP ${Number(n ?? 0).toLocaleString('en-US')}`;

export function dayLabel(iso) {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export const slotText = (startTime, endTime) => `${timeLabel(startTime)}–${timeLabel(endTime)}`;

export const todayIso = () => new Date().toLocaleDateString('en-CA');

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export const changeText = (percent) =>
  percent === null || percent === undefined ? 'No data for last month' : `${percent > 0 ? '+' : ''}${percent}% vs last month`;

export function downloadCsv(filename, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
