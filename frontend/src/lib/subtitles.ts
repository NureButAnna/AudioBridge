export type SubtitleLanguage = 'original' | 'uk';
export type ExportFormat = 'srt' | 'vtt' | 'txt';
export interface SubtitleCue { id: number; start: number; end: number; en: string; uk: string; }
export const initialCues: SubtitleCue[] = [
  { id: 1, start: 0, end: 6, en: "There's something special about making things by hand.", uk: 'Є щось особливе у створенні речей власними руками.' },
  { id: 2, start: 6, end: 11, en: 'Every piece begins with a little idea.', uk: 'Кожна річ починається з маленької ідеї.' },
  { id: 3, start: 11, end: 16, en: 'And a willingness to see where it takes you.', uk: 'І бажання побачити, куди вона тебе приведе.' },
  { id: 4, start: 16, end: 20, en: 'That is the art of slowing down.', uk: 'У цьому й полягає мистецтво сповільнюватися.' },
];

export const formatClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
};
const formatSubtitleTime = (seconds: number, format: ExportFormat): string => {
  const millis = Math.floor(seconds * 1000);
  const h = Math.floor(millis / 3600000);
  const m = Math.floor(millis / 60000) % 60;
  const s = Math.floor(millis / 1000) % 60;
  const ms = millis % 1000;
  const separator = format === 'srt' ? ',' : '.';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${separator}${String(ms).padStart(3, '0')}`;
};
export function makeExport(cues: SubtitleCue[], lang: SubtitleLanguage, format: ExportFormat): string {
  const key = lang === 'original' ? 'en' : 'uk';
  if (format === 'txt') return cues.map(cue => cue[key]).join('\n');
  const content = cues.map((cue, index) => `${format === 'srt' ? `${index + 1}\n` : ''}${formatSubtitleTime(cue.start, format)} --> ${formatSubtitleTime(cue.end, format)}\n${cue[key]}`).join('\n\n');
  return format === 'vtt' ? `WEBVTT\n\n${content}\n` : `${content}\n`;
}
export function downloadSubtitle(cues: SubtitleCue[], lang: SubtitleLanguage, format: ExportFormat): void {
  const content = makeExport(cues, lang, format);
  const mime = format === 'vtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob(['\ufeff', content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `audiobridge-demo-${lang === 'uk' ? 'uk' : 'en'}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
