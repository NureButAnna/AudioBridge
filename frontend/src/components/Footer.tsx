import { useState } from 'react';
import { ArrowUp, Facebook, Instagram, Send, Youtube } from 'lucide-react';
import Logo from './Logo';

export default function Footer() {
  const [notice, setNotice] = useState('');
  const socials = [
    { name: 'Facebook', Icon: Facebook },
    { name: 'Instagram', Icon: Instagram },
    { name: 'YouTube', Icon: Youtube },
    { name: 'Telegram', Icon: Send },
  ];
  return (
    <footer className="bg-[#f4eff9]">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-[1.1fr_.9fr_.8fr_auto] sm:gap-6 sm:py-14">
        <div><Logo large /></div>
        <div>
          <h3 className="mb-5 text-[16px] font-bold text-ink">Контакти</h3>
          <a className="block text-[15px] text-[#3e4050] hover:underline" href="tel:+380663554567">+38 (066) 355-4567</a>
          <a className="mt-1 block text-[15px] text-[#3e4050] underline underline-offset-2" href="mailto:audiobridge@gmail.com">audiobridge@gmail.com</a>
        </div>
        <div>
          <h3 className="mb-5 text-[16px] font-bold text-ink">Соціальні мережі</h3>
          <div className="flex items-center gap-3.5">
            {socials.map(({ name, Icon }) => <button key={name} title={name} aria-label={name} onClick={() => { setNotice(`Посилання на ${name} буде додано пізніше`); window.setTimeout(() => setNotice(''), 3000); }} className="grid h-9 w-9 place-items-center rounded-full bg-[#383c4c] text-white transition-transform hover:-translate-y-1 hover:bg-brand"><Icon size={19} fill={name === 'Facebook' || name === 'Youtube' ? 'currentColor' : 'none'} /></button>)}
          </div>
          {notice && <p role="status" className="mt-3 text-xs text-[#75589e]">{notice}</p>}
        </div>
        <div className="flex items-start justify-start sm:justify-end">
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex h-[92px] w-[92px] items-center justify-center gap-1 rounded-full bg-lilac text-[14px] font-bold text-white transition-transform hover:-translate-y-1 hover:bg-[#ad78db]" aria-label="Повернутись нагору">Вверх <ArrowUp size={14} /></button>
        </div>
      </div>
      <div className="bg-brand py-6 text-white/70">
        <div className="container-page flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px]">
          <span>© 2026 AI Subtitle Studio</span>
          <span title="Додайте справжню сторінку політики перед публікацією">Privacy</span>
          <span title="Додайте справжні умови використання перед публікацією">Terms</span>
        </div>
      </div>
    </footer>
  );
}
