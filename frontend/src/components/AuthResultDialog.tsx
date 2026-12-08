import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, X } from 'lucide-react';

interface AuthResultDialogProps {
  open: boolean;
  kind: 'success' | 'error';
  title: string;
  description?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
  onClose: () => void;
  busy?: boolean;
}

export default function AuthResultDialog({open, kind, title, description, primaryLabel, secondaryLabel, onPrimary, onSecondary, onClose, busy}: AuthResultDialogProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const focusedBefore = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', escape);
    // Stop scrolling underneath the confirmation dialog.
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', escape); document.body.style.overflow = oldOverflow; focusedBefore?.focus(); };
  }, [open, busy, onClose]);
  return <AnimatePresence>
    {open && <motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#20253b]/40 p-4 backdrop-blur-[2px]" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
      <motion.section
        role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title" aria-describedby={description ? 'auth-dialog-description' : undefined}
        initial={{opacity:0, y:20, scale:.97}} animate={{opacity:1, y:0, scale:1}} exit={{opacity:0, y:10, scale:.97}} transition={{duration:.22}}
        className="relative w-full max-w-[510px] rounded-[23px] border border-[#ece7e0] bg-white px-7 pb-9 pt-12 text-center shadow-[0_25px_90px_rgba(30,34,57,.24)] sm:px-12">
        <button ref={closeButton} onClick={onClose} disabled={busy} aria-label="Закрити повідомлення" className="absolute right-6 top-6 grid h-9 w-9 place-items-center rounded-xl border border-[#e8e5df] text-brand hover:bg-[#f5f1f8] disabled:opacity-60"><X size={17}/></button>
        <div className={`mx-auto mb-6 flex h-[80px] w-[80px] items-center justify-center rounded-full border-[6px] ${kind === 'success' ? 'border-[#a6d998] text-[#a6d998]' : 'border-[#aa5050] text-[#aa5050]'}`}>
          {kind === 'success' ? <Check size={52} strokeWidth={2.6} aria-hidden="true"/> : <X size={50} strokeWidth={2.9} aria-hidden="true"/>}
        </div>
        <h2 id="auth-dialog-title" className={`text-[18px] font-semibold leading-snug ${kind === 'error' ? 'text-[#b74d52]' : 'text-ink'}`}>{title}</h2>
        {description && <p id="auth-dialog-description" className="mx-auto mt-1 max-w-[380px] text-sm leading-relaxed text-[#696f81]">{description}</p>}
        {(primaryLabel || secondaryLabel) && <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
          {secondaryLabel && <button type="button" onClick={onSecondary ?? onClose} disabled={busy} className="btn-outline min-h-[45px] flex-1 !border-[#e9e5df] !text-[13px]">{secondaryLabel}</button>}
          {primaryLabel && <button type="button" onClick={onPrimary ?? onClose} disabled={busy} className="btn-primary min-h-[45px] flex-1 !text-[13px]">{busy ? 'Виконуємо…' : primaryLabel}</button>}
        </div>}
      </motion.section>
    </motion.div>}
  </AnimatePresence>;
}
