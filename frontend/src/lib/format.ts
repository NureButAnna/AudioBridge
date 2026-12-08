export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} МБ`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '—';
  const n = Math.floor(seconds);
  const minutes = Math.floor(n / 60);
  const secs = String(n % 60).padStart(2, '0');
  return n >= 3600 ? `${Math.floor(n / 3600)}:${String(minutes % 60).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

export function formatDate(date: string): string {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export const LIMIT_BYTES = 200 * 1024 * 1024;
export const ACCOUNT_BYTES = 2 * 1024 * 1024 * 1024;
export const MEDIA_FORMATS = ['mp4', 'mp3', 'wav'] as const;
