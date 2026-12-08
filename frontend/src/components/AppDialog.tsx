import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  icon?: ReactNode;
  iconTone?: 'red' | 'purple';
  title: string;
}

export default function AppDialog({open, onClose, icon, title, children, iconTone = 'purple'}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow; };
  }, [open, onClose]);
  return <AnimatePresence>{open && <motion.div
    className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#191e2c]/45 px-4 py-7 backdrop-blur-[3px]"
    initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
    onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
  >
    <motion.section role="dialog" aria-modal="true" aria-label={title}
      className="w-full max-w-[560px] rounded-[28px] bg-white p-6 shadow-[0_36px_100px_rgba(25,27,42,.25)] sm:p-8"
      initial={{opacity:0,scale:.96,y:14}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:.98,y:8}}
      transition={{duration:.2}}
    >
      <div className="mb-6 flex items-start justify-between gap-4">
        <span className={`grid h-14 w-14 place-items-center rounded-2xl ${iconTone==='red'?'bg-[#fff0f1] text-[#da424b]':'bg-[#f3edfb] text-[#514c8c]'}`}>{icon}</span>
        <button onClick={onClose} aria-label="Закрити діалог" className="grid h-10 w-10 place-items-center rounded-xl border border-[#e9e6df] text-brand transition-colors hover:bg-[#f8f4ff]"><X size={19}/></button>
      </div>
      <h2 className="text-[24px] font-extrabold leading-[1.25] tracking-tight text-ink sm:text-[28px]">{title}</h2>
      {children}
    </motion.section>
  </motion.div>}</AnimatePresence>;
}
