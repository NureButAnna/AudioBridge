import {useEffect,useMemo,useState} from 'react';
import {motion} from 'framer-motion';
import {Link,useNavigate} from 'react-router-dom';
import {AlertTriangle,FileAudio2,FileVideo2,HardDrive,KeyRound,Loader2,LogOut,Trash2} from 'lucide-react';
import Header from '../components/Header';
import AppDialog from '../components/AppDialog';
import {api,getCurrentUser,signOut,type Project,type User} from '../lib/api';
import {ACCOUNT_BYTES,formatBytes,formatDate,formatDuration} from '../lib/format';

export default function SettingsPage(){
  const navigate=useNavigate();
  const [user,setUser]=useState<User|null>(getCurrentUser());
  const [projects,setProjects]=useState<Project[]>([]);
  const [total,setTotal]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [showDelete,setShowDelete]=useState(false);
  const [confirmation,setConfirmation]=useState('');
  const [deleting,setDeleting]=useState(false);
  const [deletedCount,setDeletedCount]=useState(0);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    let active=true;
    void Promise.all([api.me(),api.projects(100,0)]).then(([newUser,list])=>{
      if(!active)return;
      setUser(newUser);setProjects(list.items);setTotal(list.total);
    }).catch(err=>{if(active)setError(err instanceof Error?err.message:'Не вдалося отримати дані акаунту.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[]);
  const statistics=useMemo(()=>({video:projects.filter(p=>p.media_type==='video').length,audio:projects.filter(p=>p.media_type==='audio').length,ready:projects.filter(p=>p.status==='ready').length,processing:projects.filter(p=>p.status==='processing').length}),[projects]);
  const logout=()=>{signOut();navigate('/login',{replace:true});};
  const deleteAll=async()=>{
    if(confirmation.trim()!=='ВИДАЛИТИ')return;
    setDeleting(true);setError('');setNotice('');setDeletedCount(0);
    let removed=0;
    try{
      // Page through the authenticated API until all projects have been deleted.
      // The server, rather than the browser, enforces ownership on every DELETE.
      while(true){
        const page=await api.projects(100,0);
        if(page.items.length===0)break;
        for(const item of page.items){
          await api.deleteProject(item.id);
          removed++;setDeletedCount(removed);
        }
      }
      const newUser=await api.me();
      setUser(newUser);setProjects([]);setTotal(0);setShowDelete(false);setConfirmation('');
      setNotice(`Усі проєкти видалено (${removed}).`);
    }catch(err){
      setError(`Видалено ${removed} проєктів, але операцію перервано: ${err instanceof Error?err.message:'помилка API'}. Оновіть сторінку, щоб перевірити залишок.`);
      try{const page=await api.projects(100,0);setProjects(page.items);setTotal(page.total);}catch{}
    }finally{setDeleting(false);}
  };
  return <motion.main initial={{opacity:0}} animate={{opacity:1}} className="min-h-screen bg-paper pb-20"><Header/>
    <div className="container-page pt-6"><nav className="mb-5 flex items-center gap-2 text-xs text-[#858899]"><Link to="/workspace" className="hover:text-brand">Головна</Link><span>›</span><span className="text-ink">Редагування профілю</span></nav>
      <h1 className="mb-7 text-[clamp(26px,3vw,34px)] font-semibold tracking-tight text-ink">Налаштування акаунту</h1>
      {error&&<p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice&&<p role="status" className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}
      {loading?<div className="flex items-center gap-2 py-20 text-sm text-[#8d90a0]"><Loader2 className="animate-spin" size={17}/>Завантаження налаштувань...</div>:<div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#e5e3dc] bg-white p-6"><h2 className="mb-5 text-base font-semibold text-ink">Особиста інформація</h2><label className="label-field">Ім’я<input readOnly value={user?.name??''} className="input-field mt-2 !h-11 !bg-[#fdfbf9]"/></label><label className="label-field mt-4">Email<input readOnly value={user?.email??''} className="input-field mt-2 !h-11 !bg-[#fdfbf9]"/></label><p className="mb-4 text-[11px] text-[#9093a3]">Використовується для входу та сповіщень</p><button type="button" disabled className="btn-primary w-full">Зберегти ім'я та email</button><p className="mt-3 text-[11px] text-[#9192a1]">Редагування імені та email поки недоступне: бекенд не надає підтвердженого API для оновлення профілю.</p></section>
          <section className="rounded-2xl border border-[#e5e3dc] bg-white p-6"><div className="mb-5 flex items-center justify-between"><h2 className="text-base font-semibold text-ink">Безпека</h2><span className="rounded-full bg-[#f4f2ec] px-2.5 py-1 text-[10px] text-[#688261]">Захищено</span></div><p className="text-xs leading-relaxed text-[#73798d]">Для безпечної зміни пароля підтвердьте email одноразовим кодом. Код створює сервер, новий пароль збережеться після підтвердження.</p><Link className="btn-outline mt-5 w-full" to={`/forgot-password?email=${encodeURIComponent(user?.email??'')}`}><KeyRound size={16}/>Змінити пароль</Link></section>
          <button onClick={logout} className="flex items-center gap-2 rounded-lg px-1 py-2 text-sm text-[#89899b] hover:text-brand"><LogOut size={16}/>Вийти з облікового акаунту</button>
          <section className="rounded-2xl border border-red-300 bg-white p-5"><div className="flex flex-wrap gap-3"><button disabled={total===0} onClick={()=>{setShowDelete(true);setConfirmation('');}} className="rounded-xl border border-red-400 px-4 py-3 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40">Видалити всі проєкти</button><button disabled title="API видалення акаунту не підтверджено" className="rounded-xl bg-red-700 px-4 py-3 text-xs font-semibold text-white opacity-50">Видалити обліковий запис</button></div><p className="mt-3 text-xs text-[#91909e]">Видалення проєктів є незворотним. Видалення акаунту стане доступним після реалізації відповідного API на бекенді.</p></section>
        </div>
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#e5e3dc] bg-white p-6"><div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-base font-semibold text-ink"><HardDrive size={18} className="text-brand"/>Сховище акаунту</h2><span className="text-xs text-[#878998]">Ліміт: {formatBytes(ACCOUNT_BYTES)}</span></div><div className="mb-2 flex items-center justify-between text-xs text-[#73788b]"><span>Обсяг сховища</span><b>{formatBytes(user?.storage_used_bytes??0)}</b></div><div className="h-2 overflow-hidden rounded-full bg-[#ebe9ef]"><div className="h-full rounded-full bg-[#b68cdc]" style={{width:`${Math.min(100,100*(user?.storage_used_bytes??0)/ACCOUNT_BYTES)}%`}}/></div><p className="mt-2 text-xs text-[#9899a7]">До 200 МБ та 60 хвилин на файл</p></section>
          <section className="rounded-2xl border border-[#e5e3dc] bg-white p-6"><div className="mb-4 flex items-center justify-between"><h2 className="text-base font-semibold text-ink">Ваші проєкти</h2><span className="rounded-full bg-[#f5f1ef] px-3 py-1 text-[11px] text-brand">{total}</span></div><div className="mb-4 flex flex-wrap gap-2 text-[11px]">{[`${statistics.video} відео`,`${statistics.audio} аудіо`,`${statistics.ready} готово`,`${statistics.processing} обробка`].map(v=><span key={v} className="rounded-full bg-[#f4f2ec] px-3 py-1 text-[#72798c]">{v}</span>)}</div><div className="divide-y divide-[#efede9] border-y border-[#efede9]">{projects.length===0?<p className="py-7 text-center text-xs text-[#8f90a0]">Ще немає проєктів</p>:projects.slice(0,8).map((project,i)=><Link key={project.id} to={`/projects/${project.id}`} className="flex items-center gap-3 py-3 hover:bg-[#faf8fd]"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${i%2?'bg-[#e2e8cf]':'bg-[#f7e7d8]'} text-[#626c8c]`}>{project.media_type==='video'?<FileVideo2 size={17}/>:<FileAudio2 size={17}/>}</span><span className="min-w-0 flex-1"><span className="block truncate text-[12px] font-semibold text-ink">{project.title}</span><span className="text-[10px] text-[#9295a0]">{project.file_format.toUpperCase()} · {formatDuration(project.duration_seconds)} · {formatDate(project.created_at)}</span></span><span className="shrink-0 rounded-full bg-[#f4f2ec] px-2 py-1 text-[10px] text-[#647b62]">{project.status==='processing'?'Обробка':project.status==='ready'?'Готово':'Завантажено'}</span></Link>)}</div><Link to="/workspace" className="btn-outline mt-4 w-full">Перейти до проєктів</Link></section>
        </div>
      </div>}
    </div>
    <AppDialog open={showDelete} onClose={()=>!deleting&&setShowDelete(false)} title="Видалити всі проєкти?" iconTone="red" icon={<Trash2 size={26}/> }>
      <p className="mt-3 text-sm leading-relaxed text-[#767b8d]">Буде назавжди видалено всі {total} проєктів, медіафайли, субтитри та переклади. Відновити їх буде неможливо.</p>
      <label className="label-field mt-6" htmlFor="all-delete-phrase">Для підтвердження введіть ВИДАЛИТИ</label><input id="all-delete-phrase" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={deleting} placeholder="ВИДАЛИТИ" className="input-field"/>
      {deleting&&<p role="status" className="mt-4 flex gap-2 text-xs text-[#8b718f]"><Loader2 size={15} className="animate-spin"/>Видалено {deletedCount} проєктів. Не закривайте вкладку до завершення.</p>}
      <p className="mt-4 flex gap-2 text-xs text-red-600"><AlertTriangle size={16} className="shrink-0"/>Цю дію неможливо скасувати.</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2"><button disabled={deleting} onClick={()=>setShowDelete(false)} className="btn-outline">Скасувати</button><button disabled={deleting||confirmation.trim()!=='ВИДАЛИТИ'} onClick={()=>void deleteAll()} className="inline-flex items-center gap-2 rounded-xl bg-red-700 px-5 py-3 text-xs font-semibold text-white disabled:opacity-40"><Trash2 size={16}/>Видалити всі</button></div>
    </AppDialog>
  </motion.main>;
}
