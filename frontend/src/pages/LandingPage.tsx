import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { hasSession } from '../lib/api';
import {
  ArrowRight, AudioLines, FileDown, Languages, PlayCircle, Sparkles,
  WandSparkles,
} from 'lucide-react';
import Header from '../components/Header';
import SubtitleDemo from '../components/SubtitleDemo';
import Footer from '../components/Footer';

const features = [
  { Icon: AudioLines, name: 'Транскрипція мови в текст', text: 'Створюйте синхронізовані субтитри з точними часовими мітками з аудіо чи відео.', color: 'peach', iconBg: '#f3cabb' },
  { Icon: Sparkles, name: 'AI Граматика & Пунктуація', text: 'ШІ виправляє граматику, пунктуацію і регістр, зберігаючи зміст вашого тексту.', color: 'violet', iconBg: '#ebe1f7' },
  { Icon: Languages, name: 'Миттєвий переклад', text: 'Перекладайте субтитри доступними мовами зі збереженням часових міток.', color: 'green', iconBg: '#e1e8c9' },
  { Icon: FileDown, name: 'Гнучкий експорт файлів', text: 'Завантажуйте готові субтитри у форматах SRT, VTT або TXT для роботи на інших платформах.', color: 'yellow', iconBg: '#f9e7a1' },
];
const steps = [
  { number: '01', title: 'Завантажте файл', description: 'Додайте аудіо або відеофайл до 200 МБ — система перевірить його перед обробкою.' },
  { number: '02', title: 'Налаштуйте під себе', description: 'ШІ створить таймкоди, дозволить відредагувати текст і перекласти його доступними мовами.' },
  { number: '03', title: 'Діліться зі світом', description: 'Перевірте результат у редакторі та експортуйте готовий файл.' },
];
const entrance = { initial: { opacity: 0, y: 26 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: .16 }, transition: { duration: .55 } } as const;

export default function LandingPage() {
  return (
    <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
      <Header />
      <section className="dotted-hero relative overflow-hidden border-b border-[#f4f2ea]">
        <div className="container-page relative z-[1] flex min-h-[470px] flex-col items-center justify-center pb-14 pt-14 text-center sm:min-h-[490px] sm:pb-20 sm:pt-20">
          <motion.div initial={{ opacity: 0, y: 17 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
            <div className="mb-7 inline-flex items-center gap-2 text-[12px] font-semibold text-brand"><WandSparkles size={15} /> Обробка аудіо та відео</div>
            <h1 className="mx-auto max-w-[1160px] text-[clamp(37px,5.4vw,65px)] font-extrabold leading-[1.12] tracking-[-.055em] text-ink">
              Генерація субтитрів, переклад та<br className="hidden lg:block" /> ШІ-аналіз медіа
            </h1>
            <p className="mx-auto mt-7 max-w-[790px] text-[14px] leading-[1.9] text-[#9194a2] sm:text-[16px]">
              Автоматичне розпізнавання мови з часовими мітками, граматичне покращення тексту,<br className="hidden md:block" /> переклад на різні мови та експорт у формати SRT, VTT, TXT.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link to={hasSession() ? "/workspace" : "/register"} className="btn-primary !rounded-[13px] !px-7 !py-4 shadow-[0_8px_22px_-15px_#313e77]">Почати роботу</Link>
              <a href="#demo" className="inline-flex items-center gap-2 rounded-xl px-3 py-3 text-[13px] font-bold text-[#424b6d] transition-colors hover:text-[#8a60be]"><PlayCircle size={19} fill="#3b477d" stroke="white" strokeWidth={1.5} /> Дивитися приклад</a>
            </div>
          </motion.div>
        </div>
      </section>

      <SubtitleDemo />

      <section id="features" className="scroll-mt-12 bg-paper pb-20 pt-20 sm:pb-24 sm:pt-24">
        <div className="container-page">
          <motion.div {...entrance}>
            <p className="mb-3 text-[12px] font-extrabold uppercase tracking-[.045em] text-brand">МЕНШЕ РУТИНИ — БІЛЬШЕ ТВОРЧОСТІ</p>
            <h2 className="mb-9 text-[clamp(30px,3vw,43px)] font-extrabold tracking-[-.045em] text-ink">Усе необхідне для роботи з аудіо та відео</h2>
          </motion.div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ Icon, name, text, iconBg, color }, index) => (
              <motion.article
                key={name}
                {...entrance}
                transition={{ duration: .48, delay: index * .07 }}
                className="min-h-[232px] rounded-2xl border border-[#e8e6e7] bg-white p-6 shadow-[0_4px_12px_-14px_#263252] transition-shadow hover:shadow-soft sm:p-7"
              >
                <div className="mb-5 grid h-[43px] w-[43px] place-items-center rounded-xl" style={{ backgroundColor: iconBg }}><Icon size={20} strokeWidth={1.5} className={color === 'peach' ? 'text-[#a36a59]' : 'text-brand'} /></div>
                <h3 className="mb-5 text-[15px] font-extrabold leading-snug text-ink">{name}</h3>
                <p className="text-[12px] leading-[1.75] text-[#858998]">{text}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-[#f0ede7] bg-[#f5f2eb] py-[75px] sm:py-[95px]">
        <div className="container-page grid items-center gap-12 lg:grid-cols-[.92fr_1.45fr] lg:gap-20">
          <motion.div {...entrance}>
            <p className="mb-5 text-[12px] font-extrabold uppercase tracking-[.055em] text-brand">ВІД ФАЙЛУ ДО РЕЗУЛЬТАТУ</p>
            <h2 className="max-w-[440px] text-[clamp(35px,4vw,52px)] font-extrabold leading-[1.16] tracking-[-.05em] text-ink">Як це працює</h2>
            <p className="mt-5 max-w-[390px] text-[14px] leading-[1.85] text-[#9093a1]">Ідеально підходить для подкастів, інтерв’ю, навчальних курсів, відеоблогів і кіно.</p>
            <div className="mt-5 flex gap-2">
              {['MP4', 'MP3', 'WAV'].map(f => <span key={f} className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#858a9e]">{f}</span>)}
            </div>
          </motion.div>
          <motion.div {...entrance} className="flex flex-col gap-8">
            {steps.map(({ number, title, description }) => (
              <div key={number} className="flex items-start gap-5">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[14px] font-bold ${number === '02' ? 'bg-[#f1e7fa] text-[#8960c0]' : 'bg-white text-brand'}`}>{number}</span>
                <div className="pt-0.5">
                  <h3 className="text-[17px] font-extrabold leading-tight text-ink">{title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#9093a2]">{description}</p>
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      <section className="bg-paper py-20 text-center sm:py-24">
        <motion.div {...entrance} className="container-page">
          <h2 className="mx-auto max-w-[1100px] text-[clamp(27px,3.3vw,42px)] font-extrabold leading-tight tracking-[-.04em] text-ink">Готові створювати субтитри для своїх проєктів?</h2>
          <p className="mx-auto mt-2.5 max-w-[850px] text-[13px] leading-relaxed text-[#9696a4]">Створіть акаунт, завантажуйте відео та аудіофайли, редагуйте та перекладайте матеріали без обмежень.</p>
          <Link className="btn-primary mt-7 !rounded-xl !px-6" to="/register">Зареєструватися зараз <ArrowRight size={17} /></Link>
        </motion.div>
      </section>
      <Footer />
    </motion.main>
  );
}
