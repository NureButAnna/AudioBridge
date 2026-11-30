/** Utilities shared by the subtitle editor and its tests. Timings use integer milliseconds. */
export interface TimedSegment { start_time_ms: number; end_time_ms: number; text: string; }
export function formatTimeMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '00:00:00.000';
  const value = Math.floor(ms);
  return `${String(Math.floor(value / 3600000)).padStart(2, '0')}:${String(Math.floor(value / 60000) % 60).padStart(2, '0')}:${String(Math.floor(value / 1000) % 60).padStart(2, '0')}.${String(value % 1000).padStart(3, '0')}`;
}
/** HH:MM:SS.mmm or MM:SS.mmm. Rejects malformed or out-of-range values. */
export function parseTimeMs(input: string): number | null {
  const value = input.trim().replace(',', '.');
  const long = /^(\d{1,3}):([0-5]\d):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(value);
  const short = /^(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(value);
  if (!long && !short) return null;
  const hours = long ? Number(long[1]) : 0;
  const minutes = long ? Number(long[2]) : Number(short![1]);
  const seconds = long ? Number(long[3]) : Number(short![2]);
  const fraction = long ? long[4] : short![3];
  const result = ((hours * 60 + minutes) * 60 + seconds) * 1000 + Number((fraction ?? '').padEnd(3, '0') || 0);
  return Number.isSafeInteger(result) ? result : null;
}
export function validateTimeline(segments: TimedSegment[], durationSeconds?: number | null): string | null {
  if (!segments.length) return 'Додайте принаймні один сегмент субтитрів.';
  let previousEnd = 0;
  const maxMs = typeof durationSeconds === 'number' && Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.round(durationSeconds * 1000) : null;
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    const n = index + 1;
    if (!segment.text.trim()) return `Сегмент ${n}: текст не може бути порожнім.`;
    if (segment.text.length > 2000) return `Сегмент ${n}: максимальна довжина тексту — 2000 символів.`;
    if (![segment.start_time_ms, segment.end_time_ms].every(Number.isSafeInteger) || segment.start_time_ms < 0 || segment.end_time_ms <= segment.start_time_ms) {
      return `Сегмент ${n}: початок повинен бути раніше закінчення.`;
    }
    if (index > 0 && segment.start_time_ms < previousEnd) return `Сегмент ${n}: часовий інтервал перетинається з попереднім.`;
    if (maxMs !== null && segment.end_time_ms > maxMs + 1000) return `Сегмент ${n}: час виходить за тривалість медіа.`;
    previousEnd = segment.end_time_ms;
  }
  return null;
}
