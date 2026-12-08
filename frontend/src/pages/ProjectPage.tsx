import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {motion} from 'framer-motion';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {AlertCircle,AudioLines,Check,CheckCircle2,ChevronDown,Clock3,Copy,Download,Info,Languages,Loader2,LockKeyhole,PencilLine,Plus,RefreshCw,Search,Sparkles,Trash2,X} from 'lucide-react';
import Header from '../components/Header';
import AppDialog from '../components/AppDialog';
import ProjectMediaPlayer from '../components/ProjectMediaPlayer';
import {api,hasSession,type ExportFormat,type Language,type Project,type SegmentInput,type SubtitleDetail,type SubtitleVersion} from '../lib/api';
import {formatBytes,formatDate,formatDuration} from '../lib/format';
import {formatTimeMs,parseTimeMs,validateTimeline} from '../lib/timeline';

const languageName=(language:Language)=>language==='uk'?'Українська':'English';
const toDraft=(detail:SubtitleDetail):SegmentInput[]=>detail.segments.map(({start_time_ms,end_time_ms,text})=>({start_time_ms,end_time_ms,text}));

function TimeField({label,value,onCommit}:{label:string,value:number,onCommit:(value:number)=>void}){
  const [text,setText]=useState(formatTimeMs(value));
  useEffect(()=>setText(formatTimeMs(value)),[value]);
  const commit=()=>{const parsed=parseTimeMs(text);if(parsed===null){setText(formatTimeMs(value));return;}setText(formatTimeMs(parsed));if(parsed!==value)onCommit(parsed);};
  return <label className="min-w-0 flex-1"><span className="mb-1 block text-[10px] font-semibold tracking-wide text-[#9999a7]">{label}</span><input aria-label={label} title="ГГ:ХХ:СС.мс" value={text} onChange={event=>setText(event.target.value)} onBlur={commit} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();if(event.key==='Escape'){setText(formatTimeMs(value));event.currentTarget.blur();}}} className="h-9 w-full rounded-lg border border-[#e5e3dc] bg-white px-2.5 font-mono text-[11px] text-[#454c70] outline-none focus:border-[#bd8dea]"/></label>;
}

export default function ProjectPage(){
  const {id}=useParams();
  const projectId=Number(id);
  const navigate=useNavigate();
  const seekRef=useRef<((ms:number)=>void)|null>(null);
  const [project,setProject]=useState<Project|null>(null);
  const [versions,setVersions]=useState<SubtitleVersion[]>([]);
  const [selectedId,setSelectedId]=useState<number|null>(null);
  const [detail,setDetail]=useState<SubtitleDetail|null>(null);
  const [draft,setDraft]=useState<SegmentInput[]>([]);
  const [dirty,setDirty]=useState(false);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [position,setPosition]=useState(0);
  const [generationLang,setGenerationLang]=useState<Language>('uk');
  const [targetLang,setTargetLang]=useState<Language>('en');
  const [subtitleSearch,setSubtitleSearch]=useState('');
  const [onlyActive,setOnlyActive]=useState(false);
  const [titleEditing,setTitleEditing]=useState(false);
  const [titleDraft,setTitleDraft]=useState('');
  const [exportOpen,setExportOpen]=useState(false);
  const [exportVersion,setExportVersion]=useState<number|null>(null);
  const [exportFormat,setExportFormat]=useState<ExportFormat>('srt');
  const [translateOpen,setTranslateOpen]=useState(false);
  const [serviceUnavailable,setServiceUnavailable]=useState(false);

  const loadVersion=useCallback(async(versionId:number)=>{
    const version=await api.version(projectId,versionId);
    setSelectedId(version.id);setDetail(version);setDraft(toDraft(version));setDirty(false);
    return version;
  },[projectId]);
  const refresh=useCallback(async(preserveDraft=true)=>{
    const [info,list]=await Promise.all([api.project(projectId),api.versions(projectId)]);
    setProject(info);setVersions(list);setGenerationLang(info.source_language);setTitleDraft(info.title);
    const next=list.find(v=>v.id===selectedId)??list.find(v=>v.is_original)??list[0];
    if(next&&!(preserveDraft&&dirty&&next.id===selectedId))await loadVersion(next.id);
    if(!next){setDetail(null);setDraft([]);setSelectedId(null);setDirty(false);}
    setServiceUnavailable(false);
    return info;
  },[dirty,selectedId,projectId,loadVersion]);

  useEffect(()=>{
    if(!hasSession()){navigate('/login',{replace:true});return;}
    if(!Number.isInteger(projectId)||projectId<1){navigate('/workspace',{replace:true});return;}
    let active=true;
    void Promise.all([api.project(projectId),api.versions(projectId)]).then(async([info,list])=>{
      if(!active)return;
      setProject(info);setVersions(list);setGenerationLang(info.source_language);setTargetLang(info.source_language==='en'?'uk':'en');setTitleDraft(info.title);
      const first=list.find(v=>v.is_original)??list[0];
      if(first){const d=await api.version(projectId,first.id);if(active){setSelectedId(d.id);setDetail(d);setDraft(toDraft(d));}}
    }).catch(err=>{if(active){if(err&&typeof err==='object'&&'status'in err&&err.status===401)navigate('/login',{replace:true});else setError(err instanceof Error?err.message:'Не вдалося завантажити проєкт.');}}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[projectId,navigate]);

  useEffect(()=>{
    if(project?.status!=='processing')return;
    let active=true;
    const timer=window.setInterval(()=>{
      void api.project(projectId).then(async info=>{
        if(!active)return;setProject(info);setServiceUnavailable(false);
        if(info.status!=='processing'){
          const list=await api.versions(projectId);
          if(!active)return;setVersions(list);
          const version=list.find(v=>v.is_original)??list[0];
          if(version&&!dirty)await loadVersion(version.id);
          if(info.status==='ready')setNotice('Субтитри згенеровано. Їх можна редагувати, перекладати та експортувати.');
        }
      }).catch(()=>{if(active)setServiceUnavailable(true);});
    },2500);
    return()=>{active=false;window.clearInterval(timer);};
  },[project?.status,projectId,dirty,loadVersion]);
  useEffect(()=>{
    if(!dirty)return;
    const prevent=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',prevent);
    return()=>window.removeEventListener('beforeunload',prevent);
  },[dirty]);

  const selected=versions.find(v=>v.id===selectedId)??null;
  const subtitle=useMemo(()=>draft.find(item=>item.start_time_ms<=position*1000&&item.end_time_ms>position*1000)?.text??'',[draft,position]);
  const visible=useMemo(()=>draft.map((item,index)=>({...item,index})).filter(item=>{
    const q=subtitleSearch.trim().toLowerCase();
    return (!q||item.text.toLowerCase().includes(q)||formatTimeMs(item.start_time_ms).includes(q))&&(!onlyActive||(item.start_time_ms<=position*1000&&item.end_time_ms>position*1000));
  }),[draft,subtitleSearch,onlyActive,position]);
  const active=busy!=='';
  const action=async(name:string,fn:()=>Promise<void>)=>{
    setBusy(name);setError('');setNotice('');
    try{await fn();}
    catch(err){setError(err instanceof Error?err.message:'Не вдалося виконати операцію.');}
    finally{setBusy('');}
  };
  const generate=()=>void action('generate',async()=>{
    if(dirty&&!window.confirm('Є незбережені зміни. Запустити генерацію без їх збереження?'))return;
    const info=await api.generate(projectId,generationLang);
    setProject(info);setNotice('Генерацію запущено. Статус оновлюється автоматично.');
  });
  const improve=()=>void action('improve',async()=>{
    if(!selectedId)return;
    if(dirty&&!window.confirm('Незбережені зміни буде втрачено. Продовжити?'))return;
    const value=await api.improve(projectId,selectedId);setDetail(value);setSelectedId(value.id);setDraft(toDraft(value));setDirty(false);setNotice('Текст покращено за допомогою AI.');
    setVersions(await api.versions(projectId));
  });
  const translate=()=>void action('translate',async()=>{
    if(dirty&&!window.confirm('Є незбережені зміни. Продовжити переклад?'))return;
    const value=await api.translate(projectId,targetLang);
    setDetail(value);setSelectedId(value.id);setDraft(toDraft(value));setDirty(false);
    setVersions(await api.versions(projectId));setTranslateOpen(false);
    setNotice('Переклад створено та збережено на сервері.');
  });
  const cancel=()=>void action('cancel',async()=>{const info=await api.cancelGeneration(projectId);setProject(info);setNotice('Обробку скасовано.');});
  const changeVersion=async(versionId:number)=>{
    if(versionId===selectedId)return;
    if(dirty&&!window.confirm('Переключитися на іншу версію без збереження змін?'))return;
    await action('version',async()=>{await loadVersion(versionId);});
  };
  const modify=(index:number,patch:Partial<SegmentInput>)=>{setDraft(items=>items.map((item,i)=>i===index?{...item,...patch}:item));setDirty(true);setError('');};
  const add=(index:number)=>{
    const current=draft[index];if(!current)return;
    const next=draft[index+1];const mediaEnd=(project?.duration_seconds??0)*1000;
    const available=next?.start_time_ms??(mediaEnd>0?Math.round(mediaEnd):current.end_time_ms+2500);
    let start=current.end_time_ms,end=Math.min(start+2500,available);
    if(end-start<400){const gap=current.end_time_ms-current.start_time_ms;
      if(gap<800){setError('Недостатньо місця для нового сегмента. Змініть межі сусідніх сегментів.');return;}
      start=current.start_time_ms+Math.floor(gap/2);end=current.end_time_ms;
      setDraft(items=>items.flatMap((item,i)=>i===index?[{...item,end_time_ms:start},{start_time_ms:start,end_time_ms:end,text:'Новий субтитр'}]:[item]));
    }else setDraft(items=>[...items.slice(0,index+1),{start_time_ms:start,end_time_ms:end,text:'Новий субтитр'},...items.slice(index+1)]);
    setDirty(true);setError('');
  };
  const remove=(index:number)=>{setDraft(items=>items.filter((_,i)=>i!==index));setDirty(true);setError('');};
  const save=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();if(!detail)return;
    const segments=draft.map(s=>({...s,text:s.text.trim()}));
    const found=validateTimeline(segments,project?.duration_seconds);if(found){setError(found);return;}
    void action('save',async()=>{
      const result=await api.saveSegments(projectId,detail.id,segments);
      setDetail(result);setDraft(toDraft(result));setDirty(false);setNotice('Зміни збережено на сервері.');
    });
  };
  const saveTitle=()=>void action('title',async()=>{
    if(!titleDraft.trim()){setError('Вкажіть назву проєкту.');return;}
    const info=await api.updateProject(projectId,{title:titleDraft.trim()});setProject(info);setTitleEditing(false);setNotice('Назву проєкту змінено.');
  });
  const doExport=()=>void action('export',async()=>{
    const idToExport=exportVersion??selectedId;
    const version=versions.find(v=>v.id===idToExport);
    if(!idToExport||!version||!project)return;
    if(dirty){setError('Спочатку збережіть зміни у субтитрах.');setExportOpen(false);return;}
    await api.download(projectId,idToExport,exportFormat,project.title,version.language);
    setExportOpen(false);setNotice(`Експорт .${exportFormat.toUpperCase()} завершено.`);
  });
  const copySummary=()=>{if(!project?.ai_summary)return;void navigator.clipboard.writeText(project.ai_summary).then(()=>setNotice('Підсумок скопійовано.')).catch(()=>setError('Не вдалося скопіювати текст.'));};

  return <motion.main initial={{opacity:0}} animate={{opacity:1}} className="min-h-screen bg-paper pb-16"><Header/>
    <div className="container-page pt-5">
      <nav aria-label="Навігаційний шлях" className="mb-6 flex gap-2 text-xs text-[#858898]"><Link to="/workspace" className="hover:text-brand">Головна</Link><span>›</span><span className="font-semibold text-ink">Редагування проєкту</span></nav>
      {loading?<div className="flex items-center gap-2 py-32 text-[#9093a1]"><Loader2 size={19} className="animate-spin"/>Отримуємо проєкт...</div> : !project?<div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-red-700">{error||'Проєкт не знайдено.'}</div>:<>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              {titleEditing?<div className="flex w-full max-w-xl items-center gap-2"><input autoFocus maxLength={100} value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} className="input-field !h-11"/><button disabled={active} className="btn-primary !p-3" onClick={saveTitle}><Check size={17}/></button><button className="btn-outline !p-3" onClick={()=>{setTitleEditing(false);setTitleDraft(project.title);}}><X size={17}/></button></div>:<h1 className="break-words text-[clamp(27px,3vw,38px)] font-semibold tracking-[-.035em] text-ink">{project.title}<button title="Змінити назву" type="button" className="ml-2 inline-flex rounded-md p-1 text-[#aaa5b6] hover:bg-[#eee8f5]" onClick={()=>setTitleEditing(true)}><PencilLine size={16}/></button></h1>}
              {project.status==='processing'&&<span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#ede2f9] px-3 py-1 text-[10px] font-semibold text-[#66528f] sm:inline-flex"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5c488d]"/>Створюємо субтитри</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">{[project.file_format.toUpperCase(),`${formatDuration(project.duration_seconds)} duration`,formatBytes(project.file_size_bytes),`${languageName(project.source_language)} detected`].map(label=><span key={label} className="rounded-full bg-[#f4f2ec] px-3 py-1 text-[10px] text-[#747889]">{label}</span>)}</div>
            <p className="mt-3 text-[11px] text-[#8b8c99]">Створено {formatDate(project.created_at)} · Особистий робочий простір{project.status==='error'?' · Помилка обробки':''}</p>
          </div>
          <div className="w-[185px] shrink-0 sm:w-[216px]"><button disabled={!versions.length||project.status==='processing'} onClick={()=>{setExportVersion(selectedId);setExportOpen(true);}} className="btn-primary !h-12 w-full disabled:!bg-[#b8bac0]"><Download size={17}/>Export</button>{!versions.length&&<p className="mt-1.5 text-center text-[10px] text-[#8d8f9a]">Після створення субтитрів</p>}</div>
        </div>
        {serviceUnavailable&&<p role="status" className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Не вдалося оновити статус обробки. Перевірте FastAPI.</p>}
        {error&&<div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0"/>{error}</div>}
        {notice&&<div role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-[#cadabf] bg-[#f3f8ee] p-3.5 text-sm text-[#527448]"><CheckCircle2 size={17} className="mt-0.5 shrink-0"/>{notice}</div>}
        <div className={`grid min-w-0 gap-6 ${project.status==='processing'||!versions.length?'grid-cols-1':'lg:grid-cols-2'}`}>
          <section className="min-w-0 space-y-5">
            <ProjectMediaPlayer src={api.mediaUrl(projectId)} type={project.media_type} title={project.title} duration={project.duration_seconds} caption={subtitle} onPositionChange={setPosition} seekRef={seekRef}/>
            <p className="flex items-center gap-2 text-[11px] text-[#858899]"><Clock3 size={13}/>{detail?`Перегляд ${detail.is_original?'оригіналу':`перекладу ${languageName(detail.language).toLowerCase()}`} · ${formatDuration(position)}`:'Відео без субтитрів · На паузі'}</p>
            <div className="flex items-center justify-between"><h2 className="text-base font-bold text-ink">Допомога від AI</h2><Sparkles size={17} className="text-brand"/></div>
            <div className="rounded-xl border border-[#e5e3dc] bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-4"><div><p className="text-xs font-semibold text-ink">Мова джерела</p>{project.status==='processing'&&<p className="mt-1 text-[10px] text-[#9697a3]">Не можна змінити під час створення субтитрів</p>}</div><label className="relative"><span className="sr-only">Мова джерела</span><select disabled={project.status==='processing'||active} value={generationLang} onChange={e=>setGenerationLang(e.target.value as Language)} className="h-[42px] appearance-none rounded-xl border border-[#e5e3dc] bg-paper py-2 pl-3 pr-9 text-xs text-ink disabled:text-[#9698a6]"><option value="uk">Українська</option><option value="en">English</option></select>{project.status==='processing'?<LockKeyhole className="pointer-events-none absolute right-3 top-3.5 text-[#858b9a]" size={14}/>:<ChevronDown className="pointer-events-none absolute right-3 top-3.5 text-[#858b9a]" size={14}/>}</label></div>
              {project.status==='processing'?<>
                <button disabled className="btn-primary w-full !bg-[#8d95b9]"><Loader2 className="animate-spin" size={16}/>Створюємо субтитри...</button>
                <div className="mt-4 rounded-xl border border-[#e1e4f0] bg-[#f0f1f8] p-4"><h3 className="text-[12px] font-semibold text-ink">Розпізнаємо мовлення</h3><p className="mt-1 text-xs text-[#777d90]">AI перетворює мовлення на текст. {project.processing_step?`Етап сервера: ${project.processing_step}`:'Очікуємо оновлення від сервера.'}</p><div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full w-[38%] animate-pulse rounded-full bg-[#b789e4]"/></div><p className="mt-3 text-[11px] text-[#8588a1]">Субтитри з’являться тут після завершення обробки. Індикатор показує активність, не відсоток виконання.</p><div className="mt-4 grid grid-cols-3 gap-2 text-center text-[10px] text-[#73788c]"><span>Підготовка аудіо</span><span>Розпізнавання мовлення</span><span>Таймкоди</span></div></div>
                <div className="mt-4 flex items-center justify-between gap-3"><p className="text-[11px] text-[#878998]">Редагування та переклад стануть доступні після обробки.</p><button disabled={active} onClick={cancel} className="btn-outline shrink-0 !px-3 !py-2 !text-xs">Скасувати створення</button></div>
              </>:<><button disabled={active} onClick={generate} className="btn-primary w-full"><AudioLines size={17}/>Створити субтитри</button><p className="mt-2 text-[11px] text-[#8a8c9b]">Створіть новий оригінал. Збережені версії можуть бути оновлені сервером.</p></>}
            </div>
            {versions.length>0&&project.status!=='processing'&&<>
              <div className="flex flex-col gap-3 rounded-xl border border-[#e5e3dc] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-[12px] font-semibold text-ink">Збережіть свій голос. Допрацюйте деталі.</p><p className="mt-1 text-[11px] text-[#8c8d9a]">Допрацюйте граматику та пунктуацію за допомогою AI.</p></div><button disabled={active||!selectedId} onClick={improve} className="btn-outline shrink-0 !px-3 !py-2 !text-xs"><Sparkles size={15}/>Допрацювати за допомогою AI</button></div>
              <div className="rounded-xl border border-[#e9dff0] bg-[#f4eff9] p-4"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-[12px] font-semibold text-ink">Перекласти на</h3><label className="relative"><span className="sr-only">Мова перекладу</span><select value={targetLang} onChange={e=>setTargetLang(e.target.value as Language)} className="h-[40px] appearance-none rounded-lg border border-[#e3ddec] bg-white py-2 pl-3 pr-8 text-xs text-ink"><option value="uk">Українська</option><option value="en">English</option></select><ChevronDown size={13} className="pointer-events-none absolute right-2 top-3.5 text-[#8c8a9a]"/></label></div>
                <div className="mb-3 flex flex-wrap gap-2">{versions.filter(v=>!v.is_original).map(v=><span key={v.id} className="rounded-full bg-[#e9def7] px-2.5 py-1 text-[10px] text-[#6f58a1]">{languageName(v.language)} ✓</span>)}</div>
                <button disabled={active||!versions.some(v=>v.is_original)||versions.find(v=>v.is_original)?.language===targetLang} onClick={()=>setTranslateOpen(true)} className="btn-outline w-full !border-[#e9e4dc] !bg-[#fffcf5] !py-3 text-xs"><Languages size={16}/>Перекласти за допомогою AI</button><p className="mt-2 text-[11px] text-[#797a8c]">{versions.some(v=>!v.is_original&&v.language===targetLang)?'Переклад уже створено — його можна відкрити у редакторі.':'Переклад буде збережено в окремій версії.'}</p>
              </div>
            </>}
            {project.ai_summary&&<div className="rounded-xl border border-[#e5d8ee] bg-[#f7f2fa] p-4"><div className="flex items-center justify-between"><h3 className="text-[13px] font-semibold text-ink">AI Summary матеріалу</h3><button title="Копіювати підсумок" onClick={copySummary} className="rounded-lg p-2 text-brand hover:bg-white"><Copy size={16}/></button></div><p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#66697b]">{project.ai_summary}</p></div>}
          </section>
          {project.status!=='processing'&&versions.length>0&&<form onSubmit={save} className="min-w-0 self-start overflow-hidden rounded-xl border border-[#e5e3dc] bg-white">
            <div className="border-b border-[#edeae5] p-5"><div className="flex items-center justify-between"><h2 className="text-base font-bold text-ink">Субтитри</h2><span className="rounded-full bg-[#f5f3ef] px-3 py-1 text-[10px] text-[#8b8b98]">{draft.length} сегменти</span></div>
              <div className="mt-3 flex flex-wrap gap-1.5 rounded-xl bg-[#f4f2ec] p-1">{versions.map(v=><button type="button" key={v.id} disabled={active} onClick={()=>void changeVersion(v.id)} className={`rounded-lg px-3 py-2 text-[11px] transition-colors ${v.id===selectedId?'bg-white font-semibold text-brand shadow-sm':'text-[#888b9b] hover:bg-white/70'}`}>{v.is_original?'Оригінал':`Переклад ${languageName(v.language).toLowerCase()}`}</button>)}</div>
              <p className="mt-3 text-[11px] text-[#9695a2]">{selected?.is_original?`Оригінал · ${languageName(selected.language)}`:`${selected?languageName(selected.language):''} · Переклад`} · Натисніть на рядок для редагування</p>
              <div className="mt-3 flex items-center gap-2"><label className="relative min-w-0 flex-1"><span className="sr-only">Пошук у субтитрах</span><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#aaa4b1]"/><input placeholder="Пошук субтитрів" value={subtitleSearch} onChange={e=>setSubtitleSearch(e.target.value)} className="h-9 w-full rounded-lg border border-[#edeae8] bg-white pl-9 pr-3 text-xs outline-none focus:border-[#b68ce4]"/></label><label className="flex shrink-0 items-center gap-1.5 text-[10px] text-[#868798]"><input type="checkbox" checked={onlyActive} onChange={e=>setOnlyActive(e.target.checked)} className="accent-[#374375]"/>Активний</label></div>
            </div>
            <div className="max-h-[710px] space-y-3 overflow-y-auto p-4">
              {visible.length===0?<p className="py-12 text-center text-xs text-[#9695a2]">Сегментів за запитом не знайдено.</p>:visible.map(s=>{
                const isActive=s.start_time_ms<=position*1000&&s.end_time_ms>position*1000;
                return <div key={`${detail?.id}-${s.index}`} className="space-y-2"><div className={`rounded-xl border p-3 ${isActive?'border-[#b98beb] bg-[#fbf6ff] ring-1 ring-[#c6a3ef]':'border-[#e8e5e0] bg-white'}`}><div className="flex items-end gap-2"><TimeField label={`ПОЧАТОК · ${s.index+1}`} value={s.start_time_ms} onCommit={value=>modify(s.index,{start_time_ms:value})}/><TimeField label={`КІНЕЦЬ · ${s.index+1}`} value={s.end_time_ms} onCommit={value=>modify(s.index,{end_time_ms:value})}/><button title={`Видалити сегмент ${s.index+1}`} aria-label={`Видалити сегмент ${s.index+1}`} type="button" disabled={active} onClick={()=>remove(s.index)} className="mb-1 grid h-8 w-8 shrink-0 place-items-center rounded-md text-[#9a9aa6] hover:bg-red-50 hover:text-red-600"><Trash2 size={15}/></button></div>
                  <textarea aria-label={`Текст субтитру ${s.index+1}`} value={s.text} maxLength={2000} onChange={e=>modify(s.index,{text:e.target.value})} onFocus={()=>seekRef.current?.(s.start_time_ms)} className="mt-2 min-h-[52px] w-full resize-y rounded-lg border border-[#e9e6e1] bg-white px-3 py-2 text-[12px] leading-relaxed text-ink outline-none focus:border-[#bf91ed]"/>
                  {isActive&&<p className="flex items-center gap-2 text-[10px] text-[#6d59ad]"><AudioLines size={12}/>Відтворюється · {formatDuration(position)}</p>}</div>
                  <button type="button" disabled={active} onClick={()=>add(s.index)} className="mx-auto flex items-center gap-1 text-[11px] font-medium text-[#7079ad] hover:text-brand"><Plus size={13}/>Додати сегмент</button></div>;
              })}
            </div>
            <div className="border-t border-[#edeae5] bg-[#fffcf8] px-5 py-4"><div className="flex items-center justify-between gap-3"><p className="text-[11px] text-[#9285a5]">{dirty?'● Незбережені зміни':'✓ Усі зміни збережено'}</p><button type="submit" disabled={!dirty||active} className="btn-primary !px-4 !py-2.5 !text-xs"><Check size={15}/>{busy==='save'?'Зберігаємо...':'Зберегти зміни'}</button></div><p className="mt-3 text-[10px] text-[#a19ca9]">Зміни застосовуються лише до поточної версії субтитрів.</p></div>
          </form>}
        </div>
        <div className="mt-7 flex justify-end"><button type="button" onClick={()=>void action('refresh',async()=>{await refresh();setNotice('Проєкт оновлено.');})} disabled={active} className="inline-flex items-center gap-2 rounded-lg p-2 text-xs text-[#7d8298] hover:bg-[#f0edf3]"><RefreshCw size={14} className={busy==='refresh'?'animate-spin':''}/>Оновити дані</button></div>
      </>}
    </div>
    <AppDialog open={exportOpen} onClose={()=>!active&&setExportOpen(false)} title="Експортувати субтитри" icon={<Download size={24}/>}>
      <p className="mt-2 text-sm text-[#757a8e]">Оберіть версію та формат файлу для завантаження.</p>
      <label className="label-field mt-6" htmlFor="export-version">Версія субтитрів</label><select id="export-version" value={exportVersion??''} onChange={e=>setExportVersion(Number(e.target.value))} className="input-field">{versions.map(v=><option key={v.id} value={v.id}>{v.is_original?'Оригінал':`Переклад · ${languageName(v.language)}`}</option>)}</select>
      <p className="label-field mt-5">Формат файлу</p><div className="space-y-2">{([{format:'srt',title:'SRT',description:'SubRip subtitles · універсальний формат'},{format:'vtt',title:'VTT',description:'WebVTT · субтитри для вебплеєрів'},{format:'txt',title:'TXT',description:'Звичайний текст без таймкодів'}] as const).map(item=><label key={item.format} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${exportFormat===item.format?'border-[#aa8bd9] bg-[#fbf7ff]':'border-[#e7e3df]'}`}><input type="radio" name="export-format" checked={exportFormat===item.format} onChange={()=>setExportFormat(item.format)} className="accent-[#374375]"/><span><strong className="block text-xs text-ink">{item.title}</strong><small className="mt-1 block text-[11px] text-[#8e90a0]">{item.description}</small></span></label>)}</div>
      {dirty&&<p className="mt-4 text-xs text-amber-800">Спочатку збережіть зміни у редакторі.</p>}
      <div className="mt-7 flex justify-end gap-3"><button disabled={active} onClick={()=>setExportOpen(false)} className="btn-outline">Скасувати</button><button disabled={active||dirty} onClick={doExport} className="btn-primary"><Download size={16}/>Експортувати</button></div>
    </AppDialog>
    <AppDialog open={translateOpen} onClose={()=>!active&&setTranslateOpen(false)} title="Перекласти субтитри" icon={<Languages size={24}/> }>
      <p className="mt-3 text-sm text-[#777b8f]">Буде створено окрему версію перекладу. Оригінальні субтитри залишаться доступними.</p>
      <div className="mt-6 grid grid-cols-2 gap-3">{(['uk','en'] as Language[]).map(lang=><button key={lang} onClick={()=>setTargetLang(lang)} className={`rounded-xl border px-4 py-4 text-sm font-semibold ${targetLang===lang?'border-[#ad8be0] bg-[#f3ebfb] text-brand':'border-[#e9e5df] text-[#818394]'}`}>{languageName(lang)}</button>)}</div>
      <p className="mt-5 flex gap-2 rounded-xl bg-[#f5f1fa] p-4 text-xs leading-relaxed text-[#79758e]"><Info size={16} className="shrink-0"/>Результат залежить від налаштувань AI-сервісу на бекенді.</p>
      <div className="mt-7 flex justify-end gap-2"><button onClick={()=>setTranslateOpen(false)} className="btn-outline">Скасувати</button><button disabled={active||versions.find(v=>v.is_original)?.language===targetLang} onClick={translate} className="btn-primary"><Languages size={16}/>Перекласти</button></div>
    </AppDialog>
  </motion.main>;
}
