import { motion } from 'framer-motion';
import { AudioLines, Sparkles } from 'lucide-react';

const bars = [15, 29, 19, 35, 22, 43, 28, 35, 18, 40, 22, 30];

export default function AuthArtwork({ mode }: { mode: 'register' | 'login' }) {
  const isLogin = mode === 'login';
  return (
    <div className={`relative flex min-h-[590px] overflow-hidden rounded-2xl px-[44px] pb-12 pt-12 sm:min-h-[690px] sm:px-[48px] sm:pt-[52px] ${isLogin ? 'bg-[#ebe4f1]' : 'bg-[#eaeadd]'}`}>
      <div className="relative z-[1] w-full">
        <span className="mb-8 inline-flex items-center rounded-full bg-white/75 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[.03em] text-brand">ВАШІ ІДЕЇ — БЕЗ КОРДОНІВ</span>
        <h2 className="max-w-[440px] text-[clamp(35px,3.2vw,47px)] font-extrabold leading-[1.13] tracking-[-.055em] text-ink">
          {isLogin ? <>Повернення до<br />творчого потоку</> : <>Простір для<br />вашої наступної<br />історії</>}
        </h2>
        <p className="mt-7 max-w-[370px] text-[14px] leading-[1.9] text-[#84899b]">{isLogin ? 'Ваші проєкти, ваші слова, ваш підхід. Продовжуйте саме з того місця, де зупинилися.' : 'Звільніть час для роботи, яку ви любите. Доручіть створення субтитрів штучному інтелекту.'}</p>
        <div className="relative mt-[85px] h-[236px] sm:mt-[93px]">
          <motion.div initial={{ rotate: -10, opacity: 0, y: 30 }} animate={{ rotate: -6, opacity: 1, y: 0 }} transition={{ delay: .15, duration: .55 }} className="absolute left-[2%] top-0 w-[85%] max-w-[345px] rounded-2xl bg-white px-6 pb-7 pt-5 shadow-[0_18px_55px_-40px_#445178]">
            <div className="mb-6 flex items-center justify-between gap-2">
              <span className="inline-block rounded-full bg-[#f7f5f2] px-2.5 py-1 text-[10px] text-[#8c8c9a]">English · Original</span>
              <AudioLines size={18} className="text-brand/70" />
            </div>
            <p className="text-[clamp(19px,1.8vw,24px)] font-bold leading-[1.48] tracking-[-.035em] text-[#283149]">Every piece begins<br />with a little idea.</p>
            <div className="mt-4 flex h-11 items-center gap-[4px]">
              {bars.map((height, index) => <div key={index} className="w-[5px] rounded-full bg-[#bd7ae5]" style={{ height: `${height}px` }} />)}
            </div>
          </motion.div>
          <motion.div initial={{ rotate: 12, opacity: 0, x: 35 }} animate={{ rotate: 5, opacity: 1, x: 0 }} transition={{ delay: .33, duration: .55 }} className="absolute bottom-0 left-[28%] w-[79%] max-w-[344px] rounded-2xl bg-[#f8e8a7] px-6 pb-7 pt-6 shadow-[0_20px_50px_-42px_#7b703d]">
            <div className="mb-3 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.055em] text-[#5b607f]"><Sparkles size={14} /> UKRAINIAN TRANSLATION</div>
            <p className="text-[18px] font-bold leading-[1.4] text-[#252b42]">Кожна річ починається<br />з маленької ідеї.</p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
