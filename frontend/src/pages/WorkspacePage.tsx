import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, ChevronDown, Ellipsis, FileAudio2, Film, FileText, FolderOpen, Loader2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import AppDialog from '../components/AppDialog';
import Header from '../components/Header';
import { api, getCurrentUser, hasSession, type Project } from '../lib/api';
import { formatDate, formatDuration } from '../lib/format';

const statusNames: Record<Project['status'], string> = {uploaded:'Завантажено',processing:'Обробка',ready:'Готово',error:'Помилка',cancelled:'Скасовано'};
const backgrounds = ['#f4c7b3','#dfe6cd','#f8e7aa','#e9dff8','#f8e9ab','#dbe4c6'];
type Filter = 'all'|'video'|'audio';

export default function WorkspacePage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'newest'|'oldest'|'name'>('newest');
  const [menuId, setMenuId] = useState<number|null>(null);
  const [toDelete, setToDelete] = useState<Project|null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [firstName, setFirstName] = useState(getCurrentUser()?.name?.trim().split(/\s+/)[0] || 'друже');

  useEffect(() => { if (!toast) return; const timer = window.setTimeout(()=>setToast(''),5000); return ()=>window.clearTimeout(timer); },[toast]);
  useEffect(() => {
    if (!hasSession()) { navigate('/login',{replace:true}); return; }
    let active = true;
    void (async () => {
      try {
        const [user, list] = await Promise.all([api.me(),api.projects(100,0)]);
        if (!active) return;
        setFirstName(user.name.trim().split(/\s+/)[0] || 'друже');
        setProjects(list.items); setTotal(list.total);
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && 'status' in err && (err as {status:number}).status === 401) navigate('/login',{replace:true});
        else setError(err instanceof Error ? err.message : 'Помилка завантаження проєктів.');
      } finally { if (active) setLoading(false); }
    })();
    return ()=>{active=false;};
  },[navigate]);

  const reload = async () => {
    setLoading(true); setError(''); setMenuId(null);
    try { const response = await api.projects(100,0); setProjects(response.items); setTotal(response.total); }
    catch(err){setError(err instanceof Error?err.message:'Не вдалося отримати проєкти.');}
    finally{setLoading(false);}
  };
  const loadMore = async () => {
    setLoadingMore(true);setError('');
    try { const response=await api.projects(100,projects.length); setProjects(p=>[...p,...response.items.filter(x=>!p.some(y=>y.id===x.id))]);setTotal(response.total); }
    catch(err){setError(err instanceof Error?err.message:'Не вдалося отримати наступні проєкти.');}
    finally{setLoadingMore(false);}
  };
  // Keep processing cards updated while this dashboard stays open.
  useEffect(() => {
    if (!projects.some(item => item.status === 'processing')) return;
    let active = true;
    const timer = window.setInterval(() => {
      void api.projects(100,0).then(result => {
        if (!active) return;
        setProjects(current => {
          const newer = new Map(result.items.map(item => [item.id, item]));
          return current.map(item => newer.get(item.id) ?? item);
        });
      }).catch(() => { /* Manual refresh remains available. */ });
    }, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [projects]);

  const shown = useMemo(() => projects.filter(p => (filter==='all'||p.media_type===filter) && p.title.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b) => {
    if(sort==='name')return a.title.localeCompare(b.title,'uk');
    const diff = new Date(b.created_at).getTime()-new Date(a.created_at).getTime();
    return sort==='newest'?diff:-diff;
  }),[projects,filter,search,sort]);

  const deleteSelected = async () => {
    if (!toDelete) return;
    setDeleting(true);setError('');
    try {
      await api.deleteProject(toDelete.id);
      setProjects(p=>p.filter(item=>item.id!==toDelete.id));setTotal(n=>Math.max(0,n-1));
      setToast(`Проєкт “${toDelete.title}” видалено.`);setToDelete(null);
      void api.me().catch(()=>{});
    } catch(err){setError(err instanceof Error?err.message:'Видалити проєкт не вдалося.');}
    finally{setDeleting(false);}
  };

  return <motion.main initial={{opacity:0}} animate={{opacity:1}} className="min-h-screen bg-paper pb-20">
    <Header/>
    <div className="mx-auto max-w-[1230px] px-5 pt-9 sm:px-8 lg:px-12">
      <header className="mb-8">
        <h1 className="mb-5 text-[clamp(28px,3vw,38px)] font-extrabold leading-tight tracking-tight text-ink">З поверненням, {firstName}!</h1>
        <Link to="/upload" className="btn-primary !rounded-lg !px-5 !py-2.5"><Plus size={16}/>Створити проєкт</Link>
      </header>
      <section aria-label="Список проєктів">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="mb-4 text-xl font-extrabold tracking-tight text-ink">Ваші проєкти <span className="text-[15px] font-semibold text-[#a4a4ad]">{total ? `(${total})` : ''}</span></h2>
            <div className="flex items-center gap-2" role="group" aria-label="Фільтрувати проєкти">
              {([{id:'all',name:'Всі'},{id:'video',name:'Відео'},{id:'audio',name:'Аудіо'}] as const).map(f=><button key={f.id} onClick={()=>setFilter(f.id)} aria-pressed={filter===f.id} className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${filter===f.id?'border-brand bg-brand text-white':'border-[#ebe7e2] bg-white text-[#8b8c98] hover:border-[#ab9cd2]'}`}>{f.name}</button>)}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative min-w-0 flex-1 sm:w-[245px]"><span className="sr-only">Пошук проєктів</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9598a8]"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Пошук проєктів" className="h-10 w-full rounded-lg border border-[#e9e7e5] bg-white pl-9 pr-3 text-xs text-ink outline-none focus:border-[#afa3d8]"/></label>
            <label className="relative"><span className="sr-only">Сортування</span><select value={sort} onChange={e=>setSort(e.target.value as typeof sort)} className="h-10 appearance-none rounded-lg border border-[#e9e7e5] bg-white py-2 pl-3 pr-8 text-xs text-[#6b6c80] focus:border-brand focus:outline-none"><option value="newest">Спочатку нові</option><option value="oldest">Спочатку старі</option><option value="name">За назвою</option></select><ChevronDown size={14} className="pointer-events-none absolute right-2 top-3 text-brand"/></label>
            <button title="Оновити з сервера" aria-label="Оновити список" onClick={()=>void reload()} disabled={loading} className="grid h-10 w-10 place-items-center rounded-lg border border-[#e9e7e5] bg-white text-brand hover:bg-[#f4f0fa]"><RefreshCw size={16} className={loading?'animate-spin':''}/></button>
          </div>
        </div>
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><AlertCircle size={19} className="shrink-0"/>{error}</div>}
        {loading ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({length:6}).map((_,i)=><div key={i} className="h-[174px] animate-pulse rounded-2xl bg-[#eee9e6]"/>)}</div> : projects.length===0 ?
          <div className="grid min-h-[320px] place-content-center rounded-2xl border border-[#efede9] bg-white text-center"><FolderOpen size={35} className="mx-auto mb-4 text-[#afa4c8]"/><h3 className="text-lg font-extrabold text-ink">У вас ще немає проєктів</h3><p className="mx-auto mt-2 max-w-[380px] text-sm text-[#9393a1]">Створіть свій перший проєкт!</p><Link to="/upload" className="btn-primary mx-auto mt-5 !py-2.5"><Plus size={16}/>Створити проєкт</Link></div>
        : shown.length===0 ? <div className="grid min-h-[260px] place-content-center rounded-2xl border border-[#efede9] bg-white text-center"><Search size={29} className="mx-auto mb-3 text-[#aaa0bd]"/><p className="font-bold text-ink">За цими фільтрами проєктів не знайдено</p><button onClick={()=>{setFilter('all');setSearch('');}} className="mt-3 text-sm font-semibold text-brand underline">Очистити фільтри</button></div> :
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((project,i)=><motion.article key={project.id} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:Math.min(i*.035,.25)}} className="group relative min-h-[172px] rounded-2xl p-5 transition-transform hover:-translate-y-1" style={{background:backgrounds[i%backgrounds.length]}}>
          <Link to={`/projects/${project.id}`} className="block pr-8" aria-label={`Відкрити проєкт ${project.title}`}>
            <span className="mb-6 inline-grid h-9 w-9 place-items-center rounded-lg bg-white/75 text-[#535979]">{project.media_type==='video'?<Film size={18}/>:<FileAudio2 size={18}/>}</span>
            <h3 className="line-clamp-2 text-[15px] font-extrabold leading-snug text-ink">{project.title}</h3>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#6c7180]">{project.file_format.toUpperCase()} · {formatDuration(project.duration_seconds)} · {formatDate(project.created_at)}</p>
            <span className="mt-3 inline-flex rounded-full bg-white/65 px-2 py-1 text-[10px] font-bold text-[#535d75]">{statusNames[project.status]}</span>
          </Link>
          <div className="absolute right-4 top-4 z-10">
            <button onClick={()=>setMenuId(v=>v===project.id?null:project.id)} aria-label={`Дії з проєктом ${project.title}`} aria-expanded={menuId===project.id} className="grid h-8 w-8 place-items-center rounded-lg bg-white/50 text-[#697083] hover:bg-white"><Ellipsis size={20}/></button>
            {menuId===project.id && <div className="absolute right-0 top-10 z-20 w-40 rounded-xl border border-[#e9e5e1] bg-white p-1.5 shadow-xl"><Link to={`/projects/${project.id}`} className="flex items-center gap-2 rounded-lg p-2 text-xs text-ink hover:bg-[#f6f3fa]"><ArrowRight size={15}/>Відкрити</Link><button onClick={()=>{setToDelete(project);setMenuId(null);}} className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs text-red-600 hover:bg-red-50"><Trash2 size={15}/>Видалити</button></div>}
          </div>
        </motion.article>)}</div>}
        {projects.length<total && <button className="btn-outline mx-auto mt-8 flex" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?<Loader2 size={16} className="animate-spin"/>:<ChevronDown size={16}/>}Показати ще</button>}
      </section>
    </div>
    <AppDialog open={Boolean(toDelete)} onClose={()=>!deleting&&setToDelete(null)} title="Видалити цей проєкт?" iconTone="red" icon={<Trash2 size={25}/>}>
      <p className="mt-3 text-sm leading-relaxed text-[#747987]">Медіафайл, оригінальні субтитри та всі переклади цього проєкту буде видалено назавжди. Відновити їх не вдасться.</p>
      {toDelete && <div className="mt-6 flex items-center gap-3 rounded-xl border border-[#eee9df] bg-paper p-4"><span className="grid h-10 w-10 place-items-center rounded-lg bg-white text-brand">{toDelete.media_type==='video'?<Film size={19}/>:<FileText size={19}/>}</span><div className="min-w-0"><div className="truncate text-sm font-bold text-ink">{toDelete.title}</div><p className="mt-1 text-xs text-[#9492a0]">{toDelete.file_format.toUpperCase()} · {formatDuration(toDelete.duration_seconds)} · {statusNames[toDelete.status]}</p></div></div>}
      <p className="mt-5 text-xs text-[#9a97a1]">Інші проєкти та дані вашого акаунту залишаться без змін.</p>
      <div className="mt-7 flex flex-wrap justify-end gap-2"><button disabled={deleting} onClick={()=>setToDelete(null)} className="btn-outline !border-[#e8e6e3] !px-4 !py-3 text-xs">Залишити проєкт</button><button disabled={deleting} onClick={()=>void deleteSelected()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#bc2836] px-5 py-3 text-xs font-bold text-white hover:bg-[#9f1e2a] disabled:opacity-50">{deleting?<Loader2 size={16} className="animate-spin"/>:<Trash2 size={15}/>}Видалити проєкт</button></div>
    </AppDialog>
    <AnimatePresence>{toast && <motion.div role="status" initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-16}} className="fixed inset-x-4 top-5 z-[120] mx-auto flex max-w-[630px] items-center gap-3 rounded-xl border border-[#8797b6] bg-white px-5 py-3 text-sm shadow-lg"><CheckCircle2 size={18} className="text-green-700"/><span className="flex-1 text-ink">{toast}</span><button onClick={()=>setToast('')} title="Закрити"><X size={17}/></button></motion.div>}</AnimatePresence>
  </motion.main>;
}
