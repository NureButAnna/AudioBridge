import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, AudioLines, Check, CheckCircle2, ChevronDown, CloudUpload, FileAudio2, FileVideo2, HardDrive, Info, Loader2, Music2, RefreshCw, Sparkles, UploadCloud, X } from 'lucide-react';
import AppDialog from '../components/AppDialog';
import Header from '../components/Header';
import { api, getCurrentUser, hasSession, uploadProjectWithProgress, type Language, type Project, type UploadTask, type User } from '../lib/api';
import { ACCOUNT_BYTES, formatBytes, formatDuration, LIMIT_BYTES } from '../lib/format';

type Phase = 'select'|'uploading'|'ready';
type FormatFilter = 'all'|'video'|'audio';
interface UploadError { description:string; explanation:string; uncertain?:boolean; }
const FORMATS = [
  {extension:'MP4',kind:'video' as const,title:'MPEG-4 PART 14',icon:FileVideo2,desc:'Найпоширеніший універсальний стандарт для відео. YouTube, соцмережі та вебплатформи.',codecs:'H.264 / AVC, H.265 / HEVC, AAC',purpose:'Блоги, інтерв’ю, навчальні матеріали'},
  {extension:'MP3',kind:'audio' as const,title:'MPEG-1 AUDIO LAYER III',icon:AudioLines,desc:'Найпоширеніший аудіоформат. Підходить для подкастів, інтерв’ю та аудіозаписів.',codecs:'128, 192, 320 кбіт/с',purpose:'Подкасти, лекції, аудіонариси'},
  {extension:'WAV',kind:'audio' as const,title:'WAVEFORM AUDIO FILE',icon:AudioLines,desc:'Несжатий формат із максимальною якістю. Ідеальний для студійних записів.',codecs:'44.1 кГц / 48 кГц, 16–24 біт',purpose:'Студійні записи, мастеринг'},
];

async function probeDuration(file:File): Promise<number|null> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  return new Promise(resolve => {
    const media = document.createElement(ext==='mp4'?'video':'audio');
    const url = URL.createObjectURL(file);
    let done = false;
    const finish=(value:number|null)=>{
      if(done)return;
      done=true;
      window.clearTimeout(timer);
      media.removeAttribute('src');media.load();URL.revokeObjectURL(url);
      resolve(value);
    };
    media.preload='metadata';
    media.onloadedmetadata=()=>finish(Number.isFinite(media.duration)?media.duration:null);
    media.onerror=()=>finish(null);
    const timer=window.setTimeout(()=>finish(null),6000);
    media.src=url;
  });
}

export default function UploadPage(){
  const navigate = useNavigate();
  const [phase,setPhase]=useState<Phase>('select');
  const [filter,setFilter]=useState<FormatFilter>('all');
  const [drag,setDrag]=useState(false);
  const [file,setFile]=useState<File|null>(null);
  const [duration,setDuration]=useState<number|null>(null);
  const [previewUrl,setPreviewUrl]=useState('');
  const [project,setProject]=useState<Project|null>(null);
  const [progress,setProgress]=useState(0);
  const [checking,setChecking]=useState(false);
  const [serverFinishing,setServerFinishing]=useState(false);
  const [name,setName]=useState('');
  const [language,setLanguage]=useState<Language>('uk');
  const [user,setUser]=useState<User|null>(getCurrentUser());
  const [uploadError,setUploadError]=useState<UploadError|null>(null);
  const [errorModal,setErrorModal]=useState(false);
  const [cancelModal,setCancelModal]=useState(false);
  const [replaceModal,setReplaceModal]=useState(false);
  const [saving,setSaving]=useState(false);
  const [replacing,setReplacing]=useState(false);
  const [generalError,setGeneralError]=useState('');
  const inputRef=useRef<HTMLInputElement>(null);
  const currentTask=useRef<UploadTask|null>(null);
  const previewRef=useRef('');
  const active=useRef(true);

  useEffect(()=>{
    if(!hasSession()){navigate('/login',{replace:true});return;}
    active.current=true;
    void api.me().then(u=>{if(active.current)setUser(u);}).catch(()=>{});
    return ()=>{active.current=false;currentTask.current?.cancel();if(previewRef.current)URL.revokeObjectURL(previewRef.current);};
  },[navigate]);

  function updatePreview(next:File|null){
    if(previewRef.current)URL.revokeObjectURL(previewRef.current);
    const url=next?URL.createObjectURL(next):'';
    previewRef.current=url;
    setPreviewUrl(url);
  }
  function showError(description:string,explanation:string,uncertain=false){
    setUploadError({description,explanation,uncertain});setErrorModal(true);setGeneralError('');
  }
  async function onSelected(next:File|null){
    if(!next)return;
    if(phase==='uploading'||checking||saving)return;
    setUploadError(null);setGeneralError('');setProject(null);
    setFile(next);setName(next.name.replace(/\.[^.]+$/,'').slice(0,100));setProgress(0);
    const ext=next.name.split('.').pop()?.toLowerCase();
    if(!ext||!['mp4','mp3','wav'].includes(ext)){
      showError(`${next.name} має непідтримуваний формат.`, 'Можна додавати лише MP4, MP3 або WAV.');return;
    }
    if(next.size<=0){showError('Файл порожній.', 'Оберіть файл із аудіо або відеовмістом.');return;}
    if(next.size>LIMIT_BYTES){showError(`${next.name} перевищує дозволений розмір.`, `Розмір файлу — ${formatBytes(next.size)}. Максимальний розмір — 200 МБ. Стисніть файл перед повторною спробою.`);return;}
    if(user && user.storage_used_bytes + next.size > ACCOUNT_BYTES){showError('Недостатньо місця в сховищі.', `Доступний обсяг — ${formatBytes(Math.max(0,ACCOUNT_BYTES-user.storage_used_bytes))}. Звільніть місце або оберіть менший файл.`);return;}
    setChecking(true);
    const checkedDuration=await probeDuration(next);
    if(!active.current)return;
    setChecking(false);setDuration(checkedDuration);
    if(checkedDuration!==null && checkedDuration>3600){showError('Тривалість файлу перевищує одну годину.', `Тривалість — ${formatDuration(checkedDuration)}. Максимально дозволено 60 хвилин.`);return;}
    updatePreview(next);
    setPhase('uploading');setServerFinishing(false);
    const task=uploadProjectWithProgress(next,language,next.name.replace(/\.[^.]+$/,'').slice(0,100),percent=>{
      if(!active.current)return;
      setProgress(percent);if(percent===100)setServerFinishing(true);
    });
    currentTask.current=task;
    try{
      const created=await task.promise;
      if(!active.current)return;
      setProject(created);setDuration(created.duration_seconds ?? checkedDuration);
      setProgress(100);setServerFinishing(false);setPhase('ready');
      void api.me().then(u=>{if(active.current)setUser(u);}).catch(()=>{});
    }catch(error){
      if(!active.current)return;
      const status=error && typeof error==='object' && 'status' in error ? Number((error as {status:number}).status):0;
      setPhase('select');setServerFinishing(false);
      if(status===499){setFile(null);updatePreview(null);setUploadError(null);return;}
      const msg=error instanceof Error?error.message:'Сервер не зміг завантажити файл.';
      showError(status===413 ? `${next.name} перевищує ліміт сервера.` : 'Файл не вдалося завантажити',msg,status===0||status===408||status===502);
    }finally{if(currentTask.current===task)currentTask.current=null;}
  }
  function onInput(e:ChangeEvent<HTMLInputElement>){const selected=e.target.files?.[0]||null;e.target.value='';void onSelected(selected);}
  function onDrop(e:DragEvent<HTMLElement>){e.preventDefault();setDrag(false);if(phase==='select'&&!checking)void onSelected(e.dataTransfer.files?.[0]||null);}
  function cancelUpload(){currentTask.current?.cancel();setCancelModal(false);setPhase('select');setProgress(0);setFile(null);setServerFinishing(false);setUploadError(null);updatePreview(null);}
  async function replaceUploaded(){
    if(!project)return;
    setReplacing(true);setGeneralError('');
    try{
      await api.deleteProject(project.id);
      setReplaceModal(false);setPhase('select');setProject(null);setFile(null);setDuration(null);setProgress(0);updatePreview(null);
      void api.me().then(u=>{if(active.current)setUser(u);}).catch(()=>{});
      window.setTimeout(()=>inputRef.current?.click(),0);
    }catch(error){setGeneralError(error instanceof Error?error.message:'Не вдалося видалити чернетку.');}
    finally{setReplacing(false);}
  }
  async function startProcessing(){
    if(!project)return;
    if(!name.trim()){setGeneralError('Вкажіть назву проєкту.');return;}
    setSaving(true);setGeneralError('');
    try{
      await api.updateProject(project.id,{title:name.trim(),source_language:language});
      await api.generate(project.id,language);
      navigate(`/projects/${project.id}`);
    }catch(error){setGeneralError(error instanceof Error?error.message:'Не вдалося запустити обробку.');}
    finally{setSaving(false);}
  }

  const used=user?.storage_used_bytes||0;
  const formatItems=FORMATS.filter(f=>filter==='all'||f.kind===filter);
  return <motion.main initial={{opacity:0}} animate={{opacity:1}} className="min-h-screen bg-paper pb-20"><Header/>
    <div className="mx-auto max-w-[1210px] px-5 pt-8 sm:px-8 lg:px-12">
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#ebe8e3] pb-7 sm:flex-row sm:items-end">
        <div><nav aria-label="Навігаційний шлях" className="mb-4 flex items-center gap-2 text-xs text-[#91939b]"><Link to="/workspace" className="hover:text-brand">Головна</Link><span>›</span><span className="font-semibold text-ink">Створення проєкту</span></nav>
          <h1 className="text-[clamp(27px,3vw,34px)] font-extrabold tracking-tight text-ink">Додавання нового файлу</h1>
          <p className="mt-2 text-[13px] text-[#9895a1]">Завантажте відео або аудіо для автоматичного розпізнавання мови, створення субтитрів та перекладу</p>
        </div>
        <div className="flex min-w-[210px] items-center gap-3 rounded-xl border border-[#ebe6e5] bg-white px-4 py-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#f3e8fb] text-[#ae83db]"><HardDrive size={19}/></span>
          <div className="min-w-0 flex-1"><div className="flex justify-between gap-2 text-xs font-bold text-[#696b7e]"><span>Сховище акаунту</span><span className="whitespace-nowrap text-[10px] text-[#9b9aa8]">{formatBytes(used)} / 2 ГБ</span></div><div className="mt-2 h-1.5 rounded-full bg-[#f0edf0]"><div className="h-full rounded-full bg-[#c492ee]" style={{width:`${Math.min(100,used/ACCOUNT_BYTES*100)}%`}}/></div></div>
        </div>
      </div>

      {phase!=='ready' && <>
        <input ref={inputRef} aria-label="Вибрати медіафайл" type="file" accept=".mp4,.mp3,.wav,video/mp4,audio/mpeg,audio/wav" className="sr-only" onChange={onInput}/>
        <div role="button" tabIndex={phase==='select'&&!checking?0:-1} aria-label="Перетягніть файл або натисніть, щоб додати MP4, MP3 або WAV"
          onKeyDown={e=>{if((e.key==='Enter'||e.key===' ')&&phase==='select'&&!checking){e.preventDefault();inputRef.current?.click();}}}
          onClick={()=>{if(phase==='select'&&!checking)inputRef.current?.click();}}
          onDragEnter={e=>{e.preventDefault();if(phase==='select')setDrag(true);}}
          onDragLeave={e=>{e.preventDefault();if(!e.currentTarget.contains(e.relatedTarget as Node))setDrag(false);}}
          onDragOver={e=>e.preventDefault()} onDrop={onDrop}
          className={`flex min-h-[218px] flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition-colors ${drag?'border-[#ba88e2] bg-[#f2e8fd]':'border-[#e0d8ee] bg-[#f5effa]'} ${phase==='select'?'cursor-pointer hover:border-[#c99be8]':'cursor-default opacity-70'}`}>
          <CloudUpload size={33} className="mb-4 text-[#535b9b]"/>
          <h2 className="text-[18px] font-bold text-[#545a70]">{checking?'Перевіряємо медіафайл…':phase==='uploading'?'Триває завантаження…':'Перетягніть файл сюди'}</h2>
          <p className="mt-2 text-xs text-[#9b9cac]">До 200 МБ та 60 хвилин</p>
          <div className="mt-3 flex items-center gap-2">{['MP4','MP3','WAV'].map(t=><span key={t} className="rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-bold text-[#9d9da4]">{t}</span>)}</div>
          {phase==='select' && <button type="button" onClick={e=>{e.stopPropagation();inputRef.current?.click();}} disabled={checking} className="btn-primary mt-4 !rounded-lg !px-5 !py-2.5 text-xs">{checking?<Loader2 size={15} className="animate-spin"/>:null}Додати файл</button>}
        </div>
      </>}

      {phase==='uploading' && file && <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-[#e6e3ea] bg-white p-5 sm:flex-row sm:items-center">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#f1eafa] text-brand">{file.name.toLowerCase().endsWith('mp4')?<FileVideo2 size={24}/>:<FileAudio2 size={24}/>}</div>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="max-w-full truncate text-sm font-bold text-ink">{file.name}</h3><span className="text-sm font-extrabold text-brand">{progress}%</span></div>
          <p className="mt-1 text-xs text-[#9394a2]">{serverFinishing?'Дані передано. Сервер перевіряє та зберігає файл…':`${formatBytes(Math.round(file.size*progress/100))} із ${formatBytes(file.size)} · Завантаження на сервер`}</p>
          <div role="progressbar" aria-label="Прогрес завантаження файлу" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2 overflow-hidden rounded-full bg-[#f0eced]"><motion.div className="h-full rounded-full bg-[#bb80ea]" animate={{width:`${progress}%`}} transition={{duration:.15}}/></div>
          <p className="mt-2 text-[11px] text-[#9997a3]">{serverFinishing?'Не закривайте цю сторінку до відповіді сервера.':'Не закривайте цю сторінку'}</p>
        </div>
        <button title="Скасувати завантаження" aria-label="Скасувати завантаження" onClick={()=>setCancelModal(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#ece7e5] text-[#6a7088] hover:bg-red-50 hover:text-red-600"><X size={18}/></button>
      </div>}

      {phase==='select' && uploadError && <div role="alert" className="mt-5 flex items-start gap-3 rounded-2xl border border-[#f1999d] bg-white p-5"><FileVideo2 size={20} className="shrink-0 text-[#ce3f46]"/><div className="min-w-0 flex-1"><p className="break-all text-sm font-bold text-ink">{file?.name||'Файл'}</p><p className="mt-2 text-xs font-semibold text-red-600">{uploadError.description}</p><button onClick={()=>inputRef.current?.click()} className="btn-outline mt-3 !border-[#e4e2df] !px-3 !py-2 !text-xs">Вибрати інший файл</button></div><AlertCircle size={18} className="text-red-500"/></div>}

      {phase==='ready' && project && file && <>
        <div role="status" className="mb-5 flex flex-col justify-between gap-3 rounded-xl bg-[#eaf3e8] px-5 py-4 sm:flex-row sm:items-center"><div className="flex items-center gap-3"><CheckCircle2 size={22} className="shrink-0 text-[#62935f]"/><div><p className="text-sm font-bold text-ink">Файл готовий до обробки</p><p className="mt-1 text-xs text-[#78847d]">Всі попередні перевірки успішно пройдено. Налаштуйте параметри перед створенням.</p></div></div><button onClick={()=>setReplaceModal(true)} disabled={replacing||saving} className="btn-outline shrink-0 !border-[#aeb5c9] !px-4 !py-2.5 !text-xs">{replacing?<Loader2 size={14} className="animate-spin"/>:null}Вибрати інший файл</button></div>
        <div className="grid gap-7 rounded-[20px] border border-[#ebe7e8] bg-white p-5 lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.35fr)] lg:p-7">
          <div className="space-y-4">
            <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-2xl bg-[#22283a] text-white">
              {file.name.toLowerCase().endsWith('.mp4') ? <video src={previewUrl} controls preload="metadata" className="aspect-video w-full bg-[#22283a]"/> : <div className="flex w-full flex-col items-center justify-center p-7"><div className="mb-6 grid h-16 w-16 place-items-center rounded-xl bg-[#3d457b] text-[#bb8aeb]"><Music2 size={32}/></div><p className="mb-5 text-xs text-[#cbd0da]">{file.name.split('.').pop()?.toUpperCase()} · {formatDuration(duration)}</p><audio src={previewUrl} controls preload="metadata" className="w-full max-w-[360px]" aria-label="Прослухати медіафайл"/></div>}
            </div>
            <div className="grid grid-cols-2 gap-2.5">{[
              ['ФОРМАТ',project.file_format.toUpperCase()],['ТРИВАЛІСТЬ',formatDuration(duration ?? project.duration_seconds)],['РОЗМІР ФАЙЛУ',formatBytes(project.file_size_bytes)],['АУДІОДОРІЖКА',project.has_audio_track?'Активний':'Не знайдено'],
            ].map(([label,value])=><div key={label} className="rounded-xl border border-[#eae4d9] bg-paper px-4 py-3"><p className="text-[10px] font-bold text-[#9996a3]">{label}</p><p className="mt-1 text-[13px] font-extrabold text-ink">{value}</p></div>)}</div>
            <div className="space-y-2 rounded-xl border border-[#e1d8ef] bg-[#f7f2fb] p-4 text-[11px] text-[#6d7183]"><p className="mb-2 font-bold text-brand">Перевірка медіафайлу</p>
              <p className="flex gap-2"><CheckCircle2 size={15} className="shrink-0 text-green-700"/>Формат {project.file_format.toUpperCase()} дозволений</p>
              <p className="flex gap-2"><CheckCircle2 size={15} className="shrink-0 text-green-700"/>Розмір {formatBytes(project.file_size_bytes)} в межах ліміту</p>
              <p className="flex gap-2"><CheckCircle2 size={15} className="shrink-0 text-green-700"/>Тривалість до 60 хв</p>
              <p className="flex gap-2">{project.has_audio_track?<CheckCircle2 size={15} className="shrink-0 text-green-700"/>:<AlertCircle size={15} className="shrink-0 text-red-600"/>}{project.has_audio_track?'Аудіодоріжка присутня':'Бекенд не виявив аудіодоріжку'}</p>
            </div>
          </div>
          <div className="flex flex-col">
            <label className="label-field" htmlFor="ready-title">Назва проєкту</label>
            <input id="ready-title" maxLength={100} className="input-field" value={name} onChange={e=>setName(e.target.value)}/>
            <p className="mb-5 mt-1 text-[11px] text-[#9696a4]">До 100 символів · {name.length}/100</p>
            <label className="label-field" htmlFor="ready-language">Основна мова аудіо</label>
            <div className="relative"><select id="ready-language" className="input-field appearance-none" value={language} onChange={e=>setLanguage(e.target.value as Language)}><option value="uk">ua Українська (Ukrainian)</option><option value="en">en English</option></select><ChevronDown size={16} className="pointer-events-none absolute right-4 top-4 text-[#82889b]"/></div>
            <p className="mb-4 mt-6 text-sm font-bold text-ink">Початкові операції ШІ</p>
            <div className="space-y-3">{[
              ['Створити субтитри із таймкодами','ШІ розіб’є мову на сегменти у форматі HH:MM:SS.mmm'],
              ['Покращити граматику та пунктуацію','Автоматичне коригування розпізнаного тексту'],
              ['Згенерувати стислий зміст / AI Summary','Короткий зміст основного медіаматеріалу'],
            ].map(([title,text])=><div key={title} className="flex gap-3"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-brand text-white"><Check size={13}/></span><div><p className="text-[13px] font-bold text-ink">{title}</p><p className="mt-1 text-xs text-[#9c9aa4]">{text}</p></div></div>)}</div>
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-[#f9f6fd] px-3 py-2.5 text-[11px] leading-relaxed text-[#8d889b]"><Info size={16} className="shrink-0"/>Усі три кроки виконуються стандартним конвеєром бекенду; окремі перемикачі для них API поки не підтримує.</p>
            {generalError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{generalError}</p>}
            <div className="mt-6 border-t border-[#ece8e8] pt-5"><button disabled={saving||replacing||!project.has_audio_track} onClick={()=>void startProcessing()} className="btn-primary w-full !rounded-lg !py-3.5">{saving?<Loader2 size={17} className="animate-spin"/>:<Sparkles size={17}/>} {saving?'Запускаємо розпізнавання…':'Редагувати проєкт →'}</button><p className="mt-3 text-center text-[11px] leading-relaxed text-[#a4a1ab]">Після натискання почнеться розпізнавання мови. Проєкт відкриється в редакторі.</p></div>
          </div>
        </div>
        <p className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eae6e5] bg-white px-5 py-4 text-xs text-[#9895a3]"><span className="flex items-center gap-2"><CloudUpload size={17}/>Хочете завантажити інший файл? Поверніться до вибору вище.</span><span className="flex gap-2">{['MP3','MP4','WAV'].map(t=><b key={t} className="rounded-full bg-[#f4f0ee] px-2 py-1 text-[10px]">{t}</b>)}</span></p>
      </>}

      {phase!=='ready' && <>
        <div className="mt-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h2 className="text-[24px] font-extrabold tracking-tight text-ink">Всі підтримувані формати файлів</h2><p className="mt-2 text-xs text-[#9695a2]">Перелік усіх 3 мультимедійних контейнерів, їхні характеристики, рекомендовані кодеки та призначення.</p></div>
          <div role="group" aria-label="Фільтри форматів" className="flex flex-wrap gap-2">{([{id:'all',name:'Всі формати (3)'},{id:'video',name:'Відео (1)'},{id:'audio',name:'Аудіо (2)'}] as const).map(item=><button key={item.id} aria-pressed={filter===item.id} onClick={()=>setFilter(item.id)} className={`rounded-full border px-3 py-2 text-[11px] font-bold ${filter===item.id?'border-brand bg-brand text-white':'border-[#e9e7e6] bg-white text-[#858394]'}`}>{item.name}</button>)}</div>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-3">{formatItems.map(f=>{
          const Icon=f.icon;
          return <article key={f.extension} className="rounded-2xl border border-[#e9e4df] bg-white p-5"><div className="mb-4 flex items-start justify-between gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#efe8fa] text-[#8f73b5]"><Icon size={21}/></span><span className="rounded-full bg-[#eaf3e4] px-2.5 py-1 text-[10px] font-bold text-[#6b8b60]">Активний</span></div><h3 className="text-base font-extrabold text-ink">{f.extension}</h3><p className="mt-1 text-[10px] font-bold text-[#9d9dad]">{f.title}</p><p className="mt-4 min-h-[56px] text-xs leading-relaxed text-[#8d90a1]">{f.desc}</p><p className="mt-3 text-[10px] font-semibold text-[#818699]">РЕКОМЕНДОВАНІ КОДЕКИ:</p><p className="mt-1 text-xs font-semibold text-ink">{f.codecs}</p><p className="mt-3 text-[10px] font-semibold text-[#818699]">СФЕРА ЗАСТОСУВАННЯ:</p><p className="mt-1 text-xs text-[#8d90a1]">{f.purpose}</p></article>;
        })}</div>
        <div className="mt-6 grid gap-6 rounded-[20px] bg-[#242a3c] p-6 text-white md:grid-cols-[.75fr_1.55fr] md:p-8"><div><span className="rounded-full bg-[#414b7d] px-3 py-1 text-[10px] font-semibold text-[#d8c1fa]">Поради для якості тексту</span><h3 className="mt-4 text-[24px] font-extrabold leading-tight">Як отримати найточніші субтитри?</h3><p className="mt-3 text-xs leading-relaxed text-[#aab1c8]">Штучний інтелект аналізує звукові коливання та структуру мовлення. Дотримання цих правил гарантує чистий та точний результат.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">{[
            ['1. Чіткість голосу','Мінімум фонового шуму, вітру та зайвих звуків значно покращує сегментацію слів.'],
            ['2. Частота дискретизації','Оптимально від 16 кГц до 48 кГц (стандартні налаштування мікрофона та студійного запису).'],
            ['3. Наявність аудіодоріжки','Відеофайл без звукового потоку або з пошкодженим кодеком не може бути розпізнаний.'],
            ['4. Квота та ліміти','Максимальний розмір одного файлу: 200 МБ, тривалість: до 60 хвилин.'],
          ].map(([title,text])=><div key={title} className="rounded-xl bg-[#353d5b] px-4 py-3"><h4 className="text-[12px] font-bold text-white">{title}</h4><p className="mt-1.5 text-[11px] leading-relaxed text-[#b0b5ca]">{text}</p></div>)}</div></div>
      </>}

    </div>

    <AppDialog open={errorModal&&Boolean(uploadError)} onClose={()=>setErrorModal(false)} title="Файл не вдалося завантажити" iconTone="red" icon={<AlertCircle size={25}/> }>
      <p className="mt-4 text-sm leading-relaxed text-[#737a8c]">{uploadError?.description} {uploadError?.uncertain ? 'Не вдалося підтвердити відповідь сервера. Якщо завантаження перервалося наприкінці, перевірте список проєктів, щоб не створити дублікат.' : 'Файл не збережено, новий проєкт не створено.'}</p>
      <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#ff737e] bg-[#fff1f1] p-4 text-[#c33442]"><AlertCircle className="shrink-0" size={20}/><p className="text-sm leading-relaxed">{uploadError?.explanation}</p></div>
      <div className="mt-7 grid gap-3 sm:grid-cols-2"><button onClick={()=>{setErrorModal(false);if(uploadError?.uncertain)navigate('/workspace');else if(file)void onSelected(file);}} disabled={!file} className="btn-outline !border-[#e8e2d9] !py-3">{uploadError?.uncertain?<Info size={16}/>:<RefreshCw size={16}/ >}{uploadError?.uncertain?'Перевірити проєкти':'Повторити спробу'}</button><button onClick={()=>{setErrorModal(false);inputRef.current?.click();}} className="btn-primary !py-3">Вибрати інший файл</button></div><button onClick={()=>setErrorModal(false)} className="mx-auto mt-5 block text-sm font-semibold text-brand">Скасувати</button>
    </AppDialog>

    <AppDialog open={cancelModal} onClose={()=>setCancelModal(false)} title="Скасувати завантаження?" icon={<UploadCloud size={26}/>}>
      <p className="mt-4 text-sm leading-relaxed text-[#737a8c]">Завантаження файлу зупиниться. Для продовження потрібно буде додати файл заново. Проєкт не буде створено, якщо запит ще не завершений.</p>
      {file && <div className="mt-6 rounded-xl border border-[#e8e4df] bg-paper p-4"><div className="flex items-center gap-3"><FileVideo2 size={24} className="text-brand"/><div><p className="text-sm font-bold text-ink">{file.name}</p><p className="mt-1 text-xs text-[#9994a0]">{formatBytes(Math.round(file.size*progress/100))} із {formatBytes(file.size)} · Завантажено {progress}%</p></div></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-[#eae7e3]"><div className="h-full rounded-full bg-[#c58bec]" style={{width:`${progress}%`}}/></div></div>}
      <div className="mt-7 grid gap-3 sm:grid-cols-2"><button onClick={cancelUpload} className="btn-outline !border-[#e7e5e1] !py-3">Скасувати завантаження</button><button onClick={()=>setCancelModal(false)} className="btn-primary !py-3">Продовжити завантаження</button></div>
    </AppDialog>

    <AppDialog open={replaceModal} onClose={()=>!replacing&&setReplaceModal(false)} title="Вибрати інший файл?" icon={<FileAudio2 size={25}/> }>
      <p className="mt-4 text-sm leading-relaxed text-[#737a8c]">Поточний медіафайл вже збережено на сервері як чернетку. Якщо продовжити, ця чернетка буде видалена разом із файлом. Ви зможете вибрати інший файл.</p>
      {project && <div className="mt-5 rounded-xl border border-[#eee8df] bg-paper px-4 py-3"><p className="break-all text-sm font-bold text-ink">{project.title}</p><p className="mt-1 text-xs text-[#9292a1]">{project.file_format.toUpperCase()} · {formatBytes(project.file_size_bytes)}</p></div>}
      {generalError && <p role="alert" className="mt-4 text-xs text-red-600">{generalError}</p>}
      <div className="mt-7 grid gap-3 sm:grid-cols-2"><button disabled={replacing} onClick={()=>setReplaceModal(false)} className="btn-outline !border-[#e7e5e1] !py-3">Залишити файл</button><button disabled={replacing} onClick={()=>void replaceUploaded()} className="btn-primary !py-3">{replacing?<Loader2 size={17} className="animate-spin"/>:null}Видалити і замінити</button></div>
    </AppDialog>
  </motion.main>;
}
