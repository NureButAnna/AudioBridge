import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check, CheckCheck, Copy, Download, FileText, Maximize, Pause, Play,
  Sparkles, Volume2, VolumeX,
} from 'lucide-react';
import {
  downloadSubtitle, formatClock, initialCues, type ExportFormat,
  type SubtitleCue, type SubtitleLanguage,
} from '../lib/subtitles';

const summary = 'Короткий зміст: Презентація новітніх мультимедійних можливостей AudioBridge. Інтеграція розпізнавання мови, швидкої генерації субтитрів та штучного інтелекту для долання мовних кордонів у сучасному просторі відеоконтенту.';
const STORAGE_KEY = 'audiobridge-demo-edits';
const styles = {
  srt: 'SubRip subtitles',
  vtt: 'Web captions',
  txt: 'Plain text',
};

export default function SubtitleDemo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(20);
  const [language, setLanguage] = useState<SubtitleLanguage>('original');
  const [cues, setCues] = useState<SubtitleCue[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === initialCues.length && parsed.every(c => typeof c.en === 'string' && typeof c.uk === 'string')) return parsed as SubtitleCue[];
      }
    } catch { /* use defaults */ }
    return initialCues;
  });
  const [toast, setToast] = useState('');
  const [editing, setEditing] = useState<number | null>(null);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(cues)); }, [cues]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const activeCue = cues.find(cue => time >= cue.start && time < cue.end) ?? cues[cues.length - 1];
  const field = language === 'original' ? 'en' : 'uk';

  async function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try { await video.play(); } catch { setToast('Не вдалося відтворити відео.'); }
    } else { video.pause(); }
  }
  function seekTo(second: number) {
    if (!videoRef.current) return;
    videoRef.current.currentTime = second;
    setTime(second);
  }
  function exportFile(format: ExportFormat) {
    downloadSubtitle(cues, language, format);
    setToast(`Файл .${format.toUpperCase()} завантажено`);
  }
  function editCue(id: number, value: string) {
    setCues(existing => existing.map(cue => cue.id === id ? { ...cue, [field]: value } : cue));
  }
  function fullScreen() {
    if (!playerRef.current) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void playerRef.current.requestFullscreen?.();
  }

  return (
    <section id="demo" className="scroll-mt-8 bg-paper py-9 sm:py-14">
      <div className="container-page">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }} transition={{ duration: .55 }}>
          <p className="mb-2 text-[12px] font-bold text-brand">Інтерактивний приклад роботи</p>
          <h2 className="mb-6 text-[clamp(23px,3vw,35px)] font-extrabold leading-snug tracking-[-.035em] text-ink">Спробуйте роботу плеєра, субтитрів та перекладу</h2>
          <div className="rounded-2xl border border-[#e7e5e5] bg-white p-4 shadow-card sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12px] font-semibold text-[#747887]">The art of slowing down</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf2df] px-3 py-1.5 text-[11px] font-semibold text-[#667b53]"><Check size={12} /> Усі зміни збережено</span>
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,2.05fr)_minmax(255px,1fr)]">
              <div ref={playerRef} className="relative flex min-h-[280px] flex-col overflow-hidden rounded-xl bg-[#1f2637] text-white sm:min-h-[320px] lg:min-h-[350px]">
                <div className="relative flex flex-1 items-center justify-center overflow-hidden">
                  <video
                    ref={videoRef}
                    src="/demo-craft.mp4"
                    poster="/demo-craft.jpg"
                    muted={muted}
                    playsInline
                    preload="metadata"
                    className="absolute inset-0 h-full w-full object-cover"
                    aria-label="Демонстраційне відео про створення виробів вручну"
                    onLoadedMetadata={e => setDuration(e.currentTarget.duration || 20)}
                    onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onEnded={() => { setPlaying(false); seekTo(0); }}
                  />
                  <button className="absolute inset-0 z-[1] cursor-pointer bg-transparent" aria-label={playing ? 'Призупинити відео' : 'Відтворити відео'} onClick={() => void togglePlay()} />
                  {!playing && <button onClick={() => void togglePlay()} aria-label="Відтворити" className="pointer-events-none absolute left-1/2 top-1/2 z-[2] grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#20283c]/65 backdrop-blur-sm"><Play size={21} fill="white" /></button>}
                  <span className="pointer-events-none absolute bottom-5 left-1/2 z-[2] max-w-[92%] -translate-x-1/2 rounded-lg bg-[#202439]/80 px-3 py-2 text-center text-[clamp(11px,1.1vw,15px)] leading-snug shadow-lg backdrop-blur-sm">{activeCue[field]}</span>
                </div>
                <div className="z-[3] flex h-[55px] shrink-0 items-center gap-3 bg-[#22283c] px-3 sm:gap-4 sm:px-4">
                  <button onClick={() => void togglePlay()} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-white/90 hover:bg-white/10" aria-label={playing ? 'Пауза' : 'Грати'}>{playing ? <Pause size={16} fill="white" /> : <Play size={16} fill="white" />}</button>
                  <span className="min-w-[82px] whitespace-nowrap text-[10px] font-medium text-[#e2e3ed] sm:text-[11px]">{formatClock(time)} / {formatClock(duration)}</span>
                  <input aria-label="Позиція відео" type="range" min="0" max={duration} step="0.1" value={Math.min(time, duration)} onChange={e => seekTo(Number(e.target.value))} className="player-progress min-w-0 flex-1" style={{ background: `linear-gradient(to right, #c59be9 ${(time / duration) * 100}%, #6e7387 ${(time / duration) * 100}%)` }} />
                  <button onClick={() => { const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }} className="text-white/90 hover:text-white" aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button>
                  <button onClick={fullScreen} className="text-white/90 hover:text-white" aria-label="На весь екран"><Maximize size={16} /></button>
                </div>
              </div>
              <div className="flex min-h-[320px] flex-col">
                <div className="mb-3 flex gap-1.5">
                  <button className={`rounded-full px-4 py-1.5 text-[11px] font-bold transition-colors ${language === 'original' ? 'bg-[#e9def9] text-[#59428d]' : 'bg-[#f5f3f0] text-[#8b8991]'}`} onClick={() => setLanguage('original')}>Original</button>
                  <button className={`rounded-full px-4 py-1.5 text-[11px] font-bold transition-colors ${language === 'uk' ? 'bg-[#e9def9] text-[#59428d]' : 'bg-[#f5f3f0] text-[#8b8991]'}`} onClick={() => setLanguage('uk')}>Українська</button>
                </div>
                <p className="mb-2 text-[11px] leading-relaxed text-[#9695a0]">Оберіть репліку, щоб перейти до потрібного моменту. Подвійне натискання — редагувати текст.</p>
                <div className="flex max-h-[276px] flex-1 flex-col gap-2 overflow-y-auto pr-1">
                  {cues.map(cue => {
                    const active = activeCue.id === cue.id;
                    return (
                      <div key={cue.id} onClick={() => seekTo(cue.start)} onDoubleClick={() => setEditing(cue.id)} className={`group cursor-pointer rounded-xl border px-3 py-3 transition-all ${active ? 'border-[#b789ed] bg-[#fcfaff] shadow-[0_0_0_1px_#b789ed]' : 'border-[#e3e3e8] bg-white hover:border-[#cfc5ec]'}`}>
                        <div className="mb-1 flex items-center justify-between gap-1">
                          <span className="text-[10px] font-medium text-[#898d9d]">{formatClock(cue.start)} → {formatClock(cue.end)}</span>
                          <button className="text-[10px] font-bold text-[#8163c5] opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Редагувати репліку ${cue.id}`} onClick={event => { event.stopPropagation(); setEditing(cue.id); }}>Редагувати</button>
                        </div>
                        {editing === cue.id ? (
                          <textarea aria-label={`Текст репліки ${cue.id}`} autoFocus rows={2} className="w-full resize-none rounded-md bg-transparent text-[12px] leading-relaxed text-ink outline-none" value={cue[field]} onChange={event => editCue(cue.id, event.target.value)} onBlur={() => setEditing(null)} onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') setEditing(null); }} />
                        ) : <p className="text-[12px] font-medium leading-relaxed text-[#30364b]">{cue[field]}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2.05fr)_minmax(255px,1fr)]">
            <div className="min-h-[157px] rounded-2xl border border-[#d4b8f2] bg-[#f6f0fb] p-5 sm:p-6">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-ink"><Sparkles size={17} className="text-[#b77ee1]" /> AI Summary матеріалу</h3>
                <button className="rounded-lg p-2 text-[#8b64b6] hover:bg-white/70" title="Копіювати підсумок" aria-label="Копіювати підсумок" onClick={() => { void navigator.clipboard?.writeText(summary).then(() => setToast('Підсумок скопійовано')).catch(() => setToast('Не вдалося скопіювати')); }}><Copy size={15} /></button>
              </div>
              <p className="max-w-[900px] text-[12px] leading-[1.85] text-[#565369]">{summary}</p>
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => exportFile('srt')} className="btn-primary !h-[48px] w-full"><Download size={17} /> Export</button>
              <div className="flex-1 rounded-xl border border-[#e8e4e4] bg-white px-4 py-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[.09em] text-[#9ba0ad]">{language === 'original' ? 'English subtitles' : 'Ukrainian translation'}</p>
                {(Object.keys(styles) as ExportFormat[]).map(format => (
                  <button key={format} onClick={() => exportFile(format)} className="flex w-full items-center gap-2.5 rounded-md px-1 py-1.5 text-left text-[12px] text-[#647087] transition-colors hover:bg-[#f5f2fa] hover:text-brand">
                    <FileText size={14} className="text-brand" /> <strong className="font-semibold">.{format.toUpperCase()}</strong> <span className="text-[#8c8c9b]">{styles[format]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          {toast && <div role="status" className="fixed bottom-6 right-6 z-50 flex max-w-[calc(100vw-3rem)] items-center gap-2 rounded-xl bg-[#323d70] px-5 py-3 text-sm font-semibold text-white shadow-soft"><CheckCheck size={17} /> {toast}</div>}
        </motion.div>
      </div>
    </section>
  );
}
