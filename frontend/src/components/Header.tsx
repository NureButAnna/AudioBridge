import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Settings, X } from 'lucide-react';
import Logo from './Logo';
import { getCurrentUser, hasSession, signOut } from '../lib/api';

export default function Header({ auth = false }: { auth?: boolean }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(hasSession());
  const dropdown = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const sync = () => setSignedIn(hasSession());
    window.addEventListener('audiobridge-auth-change', sync);
    return () => window.removeEventListener('audiobridge-auth-change', sync);
  }, []);
  useEffect(() => {
    const closeOutside = (e: MouseEvent) => { if (dropdown.current && !dropdown.current.contains(e.target as Node)) setProfileOpen(false); };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, []);
  const isLogin = location.pathname === '/login';
  const isWorkspace = location.pathname === '/settings' || location.pathname.startsWith('/workspace') || location.pathname.startsWith('/projects/') || location.pathname === '/upload' || location.pathname === '/projects/new';
  const opposite = isLogin ? '/register' : '/login';
  const user = getCurrentUser();
  const initials = (user?.name || 'A').split(' ').map(part => part.charAt(0)).filter(Boolean).slice(0, 2).join('').toUpperCase();
  const logout = () => { signOut(); setMobileOpen(false); setProfileOpen(false); navigate('/login'); };

  return <>
    <header className="relative z-30 border-b border-[#eeece6] bg-paper/95">
      <nav className="container-page flex h-[96px] items-center justify-between gap-4" aria-label="Головна навігація">
        <Logo />
        {auth ? <div className="flex items-center gap-3"><span className="hidden text-xs text-[#838697] sm:block">{isLogin ? 'Не маєте акаунту?' : 'Вже маєте акаунт?'}</span><Link className="btn-outline !rounded-lg !px-5 !py-2 text-xs" to={opposite}>{isLogin ? 'Зареєструватися' : 'Увійти'}</Link></div> : isWorkspace && signedIn ? <div className="relative" ref={dropdown}>
          <button type="button" aria-label="Меню користувача" aria-expanded={profileOpen} onClick={() => setProfileOpen(v => !v)} className="flex items-center gap-3 rounded-xl p-1.5 text-[12px] text-[#87899a] hover:bg-[#f2eff4]">
            <span className="hidden sm:inline">{user?.name || 'Мій акаунт'}</span><span className="grid h-9 w-9 place-items-center rounded-full bg-[#e9dff8] text-xs font-bold text-brand">{initials}</span>
          </button>
          {profileOpen && <div role="menu" className="absolute right-0 top-[calc(100%+10px)] z-50 w-[245px] rounded-[20px] border border-[#eee8e1] bg-white p-2 shadow-[0_18px_54px_rgba(35,40,67,.15)]">
            <Link role="menuitem" to="/settings" onClick={() => setProfileOpen(false)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm text-[#74788d] hover:bg-[#f7f3fb]"><Settings size={20} className="text-brand"/>Налаштування акаунту</Link>
            <button role="menuitem" onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm text-[#bc5255] hover:bg-[#fff4f3]"><LogOut size={20}/>Вихід</button>
          </div>}
        </div> : <>
          <div className="hidden items-center gap-8 md:flex">
            <a href="/#features" className="text-[13px] font-medium text-[#606477] hover:text-brand">Функціонал</a>
            <a href="/#demo" className="text-[13px] font-medium text-[#606477] hover:text-brand">Приклад роботи</a>
            {signedIn ? <><Link className="btn-outline !rounded-lg !px-5 !py-2 text-xs" to="/workspace">Мій кабінет</Link><button onClick={logout} className="text-xs text-[#77798d]">Вийти</button></> : <Link className="btn-outline !rounded-lg !px-5 !py-2 text-xs" to="/login">Увійти</Link>}
          </div>
          <button onClick={() => setMobileOpen(!mobileOpen)} aria-label={mobileOpen ? 'Закрити меню' : 'Відкрити меню'} className="rounded-lg p-2 text-brand md:hidden">{mobileOpen ? <X size={22}/> : <Menu size={22}/>}</button>
        </>}
      </nav>
      {!auth && !isWorkspace && mobileOpen && <div className="absolute inset-x-0 top-full z-40 flex flex-col gap-4 border-b border-[#ebe5ed] bg-paper px-6 py-5 shadow-soft md:hidden">
        <a href="/#features" onClick={()=>setMobileOpen(false)} className="text-sm font-semibold">Функціонал</a>
        <a href="/#demo" onClick={()=>setMobileOpen(false)} className="text-sm font-semibold">Приклад роботи</a>
        {signedIn ? <><Link to="/workspace" onClick={()=>setMobileOpen(false)} className="text-sm font-semibold">Мій кабінет</Link><button onClick={logout} className="text-left text-sm font-semibold">Вихід</button></> : <Link to="/login" className="text-sm font-semibold">Увійти</Link>}
      </div>}
    </header>
  </>;
}
