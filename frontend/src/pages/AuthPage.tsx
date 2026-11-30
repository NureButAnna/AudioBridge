import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthArtwork from '../components/AuthArtwork';
import AuthResultDialog from '../components/AuthResultDialog';
import CodeInput from '../components/CodeInput';
import Logo from '../components/Logo';
import { api, ApiError } from '../lib/api';

type Mode = 'register' | 'login' | 'verify' | 'forgot' | 'reset';
interface Props { mode: Mode; }
type Field = 'name' | 'email' | 'password' | 'confirm' | 'code' | 'global';
type FormErrors = Partial<Record<Field, string>>;
type Feedback = 'verifySuccess' | 'verifyError' | 'resendSuccess' | 'forgotSuccess' | 'forgotError' | 'resetSuccess' | 'resetError' | null;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECOVERY_EMAIL_KEY = 'audiobridge-pending-email';

function maskedEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email || 'ваш email';
  return `${local.substring(0, Math.min(2, local.length))}${'*'.repeat(Math.min(5, Math.max(2, local.length - 2)))}@${domain}`;
}
function passwordError(password: string): string {
  if (password.length < 8 || password.length > 64) return 'Пароль має містити від 8 до 64 символів.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Додайте мінімум одну латинську літеру та цифру.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) return 'Додайте велику та малу латинські літери.';
  return '';
}
function emailError(email: string): string { return emailPattern.test(email.trim()) ? '' : 'Введіть коректну email-адресу.'; }
function errorText(error: unknown, fallback: string): string { return error instanceof Error ? error.message : fallback; }

function AuthHeader({mode}: {mode: Mode}) {
  return <header className="relative z-10 border-b border-[#f1efea] bg-paper">
    <div className="container-page flex h-[96px] items-center justify-between gap-3">
      <Logo/>
      {(mode === 'register' || mode === 'login') && <div className="flex items-center gap-3">
        <span className="hidden text-xs text-[#838697] sm:block">{mode === 'login' ? 'Не маєте акаунту?' : 'Вже маєте акаунт?'}</span>
        <Link to={mode === 'login' ? '/register' : '/login'} className="btn-outline !rounded-lg !px-4 !py-2 !text-xs">{mode === 'login' ? 'Зареєструватися' : 'Увійти'}</Link>
      </div>}
    </div>
  </header>;
}

function AuthField({id,label,value,onChange,error,type='text',placeholder='',autoComplete,showToggle=false}: {
  id: string; label: string; value: string; onChange: (value: string) => void;
  error?: string; type?: string; placeholder?: string; autoComplete?: string; showToggle?: boolean;
}) {
  const [visible,setVisible] = useState(false);
  const actualType = showToggle ? (visible ? 'text' : 'password') : type;
  return <div className="mb-3.5">
    <label htmlFor={id} className="mb-2 block text-[12px] font-semibold text-ink">{label}</label>
    <div className="relative">
      <input id={id} type={actualType} autoComplete={autoComplete} placeholder={placeholder} value={value}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
        onChange={event => onChange(event.target.value)}
        className={`input-field h-[46px] w-full !rounded-[12px] !text-[13px] ${showToggle ? '!pr-12' : ''} ${error ? '!border-[#e96c70] focus:!ring-[#ffe5e6]' : ''}`}/>
      {showToggle && <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Приховати пароль' : 'Показати пароль'} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#7c82a8] hover:text-brand">
        {visible ? <Eye size={17}/> : <EyeOff size={17}/>}
      </button>}
    </div>
    {error && <p id={`${id}-error`} role="alert" className="mt-1.5 text-[11px] leading-relaxed text-[#d44951]">{error}</p>}
  </div>;
}

function FormSubmit({busy,children}: {busy:boolean;children:ReactNode}) {
  return <button type="submit" disabled={busy} className="btn-primary min-h-[46px] w-full !rounded-[10px] !text-[13px]">
    {busy ? <><Loader2 size={17} className="animate-spin"/> Виконуємо…</> : children}
  </button>;
}

export default function AuthPage({mode}: Props) {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => query.get('email') || sessionStorage.getItem(RECOVERY_EMAIL_KEY) || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [feedbackDetail, setFeedbackDetail] = useState('');
  const [notice, setNotice] = useState(query.has('verified') ? 'Email підтверджено! Тепер ви можете увійти.' : '');
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const isSplit = mode === 'register' || mode === 'login';
  const resetError = (field: Field) => setErrors(current => ({...current,[field]:undefined,global:undefined}));

  useEffect(() => { document.title = `AudioBridge — ${mode === 'register' ? 'Реєстрація' : mode === 'login' ? 'Авторизація' : mode === 'verify' ? 'Підтвердження особи' : mode === 'forgot' ? 'Відновлення пароля' : 'Новий пароль'}`; }, [mode]);

  const validate = (): FormErrors => {
    const found: FormErrors = {};
    if (mode === 'register' && (!name.trim() || name.trim().length > 50)) found.name = 'Вкажіть ім’я (до 50 символів).';
    if (mode !== 'reset' && mode !== 'verify' && mode !== 'login' && mode !== 'register' && mode !== 'forgot') return found;
    // The reset screen carries forward the address supplied on S05 or in its URL.
    if (emailError(email)) found.email = emailError(email);
    if (mode === 'register' || mode === 'reset') {
      const result = passwordError(password);
      if (result) found.password = result;
    }
    if (mode === 'login' && !password.trim()) found.password = 'Введіть пароль.';
    if ((mode === 'verify' || mode === 'reset') && !/^\d{6}$/.test(code)) found.code = 'Введіть усі шість цифр із коду підтвердження.';
    if (mode === 'reset' && password !== confirmPassword) found.confirm = 'Паролі не збігаються.';
    if (mode === 'reset' && !confirmPassword) found.confirm = 'Повторіть новий пароль.';
    return found;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice('');
    const found = validate(); setErrors(found);
    if (Object.keys(found).length) return;
    setPending(true);
    try {
      if (mode === 'register') {
        await api.register(name.trim(), email.trim(), password);
        sessionStorage.setItem(RECOVERY_EMAIL_KEY,email.trim());
        navigate(`/verify?email=${encodeURIComponent(email.trim())}`);
      } else if (mode === 'verify') {
        await api.verifyEmail(email.trim(), code);
        sessionStorage.removeItem(RECOVERY_EMAIL_KEY);
        setFeedback('verifySuccess');
      } else if (mode === 'login') {
        await api.login(email.trim(), password);
        const next = query.get('next');
        navigate(next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/workspace', {replace:true});
      } else if (mode === 'forgot') {
        await api.forgotPassword(email.trim());
        sessionStorage.setItem(RECOVERY_EMAIL_KEY,email.trim());
        setFeedback('forgotSuccess');
      } else if (mode === 'reset') {
        await api.resetPassword(email.trim(), code, password);
        sessionStorage.removeItem(RECOVERY_EMAIL_KEY);
        setFeedback('resetSuccess');
      }
    } catch (error) {
      const message = errorText(error,'Не вдалося виконати запит. Спробуйте пізніше.');
      setFeedbackDetail(message);
      if (mode === 'verify') { setErrors({code:'Невірний або прострочений код підтвердження.'}); setFeedback('verifyError'); }
      else if (mode === 'forgot') setFeedback('forgotError');
      else if (mode === 'reset') {
        if (error instanceof ApiError && [400, 401, 422].includes(error.status)) {
          setErrors({code:'Невірний код підтвердження. Спробуйте ще раз.'});
        } else setFeedback('resetError');
      } else setErrors({global:message});
    } finally { setPending(false); }
  };

  const resend = async () => {
    if (emailError(email)) { setErrors({email:emailError(email)}); setFeedback(null); return; }
    setResending(true);
    try {
      await api.resendCode(email.trim(),'registration');
      setErrors({}); setFeedback('resendSuccess');
    } catch (error) {
      setFeedbackDetail(errorText(error,'Не вдалося надіслати код.'));
      setFeedback('verifyError');
    } finally { setResending(false); }
  };

  const gotoLogin = () => navigate('/login',{replace:true});
  const closeFeedback = () => {
    const prior = feedback;
    setFeedback(null);
    if (prior === 'verifySuccess' || prior === 'resetSuccess') gotoLogin();
  };
  const feedbackProps = useMemo(() => {
    switch(feedback) {
      case 'verifySuccess': return {kind:'success' as const,title:'Особу успішно підтверджено!',primaryLabel:'Перейти до авторизації',onPrimary:gotoLogin};
      case 'verifyError': return {kind:'error' as const,title:'Виникла помилка!',description:'Спробуйте пізніше або отримайте новий код.',primaryLabel:'Надіслати код повторно',onPrimary:() => {void resend();},busy:resending};
      case 'resendSuccess': return {kind:'success' as const,title:'Новий код створено!',description:'У локальному режимі знайдіть його в логах Docker.',primaryLabel:'Продовжити',onPrimary:() => setFeedback(null)};
      case 'forgotSuccess': return {kind:'success' as const,title:'Код успішно надіслано на email.',description:'У локальному режимі код доступний у логах контейнера backend.',primaryLabel:'Змінити пароль',secondaryLabel:'Скасувати',onPrimary:() => navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`),onSecondary:() => setFeedback(null)};
      case 'forgotError': return {kind:'error' as const,title:'Виникла помилка!',description:feedbackDetail || 'Спробуйте пізніше або вкажіть інший email.'};
      case 'resetSuccess': return {kind:'success' as const,title:'Пароль успішно змінено!',primaryLabel:'Авторизація',secondaryLabel:'На головну',onPrimary:gotoLogin,onSecondary:() => navigate('/')};
      case 'resetError': return {kind:'error' as const,title:'Виникла помилка!',description:feedbackDetail || 'Не вдалося змінити пароль. Повторіть спробу.'};
      default: return {kind:'success' as const,title:''};
    }
    // Callbacks used here are intentionally recomputed with the current form state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback, feedbackDetail, email, resending]);

  const visibleErrors = errors.global ? <div role="alert" className="mb-4 rounded-lg border border-[#f2ced0] bg-[#fff1f2] px-3 py-2.5 text-[12px] leading-relaxed text-[#b74d52]">
    {errors.global}
    {mode === 'login' && /verif|підтверд/i.test(errors.global) && <Link to={`/verify?email=${encodeURIComponent(email.trim())}`} className="ml-1 font-bold underline">Підтвердити email</Link>}
  </div> : null;
  const dockerHint = <p className="mt-5 text-center text-[11px] leading-relaxed text-[#9695a4]">У локальному режимі код можна знайти командою <code className="font-semibold text-brand">docker compose logs --tail=100 backend</code> у папці backend.</p>;

  return <motion.main initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.23}} className="min-h-screen bg-paper">
    <AuthHeader mode={mode}/>
    {isSplit ? <div className="container-page grid min-h-[calc(100vh-96px)] items-center gap-10 pb-14 pt-7 lg:grid-cols-2 lg:gap-[clamp(55px,7vw,120px)] lg:pb-12 lg:pt-8">
      <motion.div initial={{opacity:0,x:-24}} animate={{opacity:1,x:0}} transition={{duration:.5}} className="w-full"><AuthArtwork mode={mode === 'login' ? 'login' : 'register'}/></motion.div>
      <motion.div initial={{opacity:0,x:24}} animate={{opacity:1,x:0}} transition={{duration:.5,delay:.09}} className="mx-auto w-full max-w-[410px]">
        <h1 className="mb-6 text-[clamp(28px,3vw,35px)] font-extrabold tracking-[-.035em] text-ink">{mode === 'register' ? 'Реєстрація' : 'Авторизація'}</h1>
        <form onSubmit={event => {void handleSubmit(event);}} noValidate>
          {mode === 'register' && <AuthField id="auth-name" label="Ім’я" autoComplete="name" placeholder="Alex Morgan" value={name} onChange={value=>{setName(value);resetError('name');}} error={errors.name}/>}
          <AuthField id="auth-email" label="Email" type="email" autoComplete="email" placeholder="alex.morgan@email.com" value={email} onChange={value=>{setEmail(value);resetError('email');}} error={errors.email}/>
          <AuthField id="auth-password" label="Пароль" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Введіть пароль" value={password} onChange={value=>{setPassword(value);resetError('password');}} error={errors.password} showToggle/>
          {mode === 'login' && <div className="mb-6 text-right"><Link to="/forgot-password" className="text-[12px] font-medium text-[#777eaa] hover:text-brand hover:underline">Забули пароль?</Link></div>}
          {visibleErrors}
          <FormSubmit busy={pending}>{mode === 'register' ? 'Створити акаунт' : 'Увійти'}</FormSubmit>
          {mode === 'register' && <p className="mx-auto mt-4 max-w-[370px] text-center text-[11px] leading-[1.6] text-[#a5a3b0]">Реєструючись, ви погоджуєтеся з нашою політикою конфіденційності.</p>}
          {notice && <p role="status" className="mt-4 rounded-lg bg-[#edf7e9] p-3 text-xs text-[#51754a]">{notice}</p>}
        </form>
      </motion.div>
    </div> : <div className="container-page flex min-h-[calc(100vh-96px)] flex-col items-center justify-center px-4 pb-20 pt-10">
      <motion.div initial={{opacity:0,y:19}} animate={{opacity:1,y:0}} transition={{duration:.45}} className="w-full max-w-[440px]">
        <section className="overflow-hidden rounded-[23px] border border-[#eae8e4] bg-white shadow-[0_8px_40px_-34px_rgba(40,46,70,.18)]">
          <div className="px-6 pb-7 pt-9 sm:px-9 sm:pb-9 sm:pt-10">
            <h1 className="text-center text-[clamp(24px,3vw,28px)] font-extrabold tracking-[-.04em] text-ink">
              {mode === 'verify' ? 'Підтвердження особи' : mode === 'forgot' ? 'Відновлення паролю' : 'Створіть новий пароль'}
            </h1>
            <p className="mx-auto mb-8 mt-2 max-w-[360px] text-center text-[12px] leading-[1.5] text-[#9494a2]">
              {mode === 'verify' ? <>Введіть код, який надійшов на ваш email:<br/><span className="text-[#85869a]">{maskedEmail(email)}</span></> : mode === 'forgot' ? 'Введіть email, на який зареєстрований ваш акаунт. Ми відправимо код підтвердження.' : <>Ми відправили 6-значний код на <span className="text-[#85869a]">{maskedEmail(email)}</span></>}
            </p>
            <form onSubmit={event => {void handleSubmit(event);}} noValidate>
              {mode === 'forgot' && <AuthField id="recovery-email" label="Email" value={email} onChange={value=>{setEmail(value);resetError('email');}} error={errors.email} type="email" autoComplete="email" placeholder="alex.morgan@email.com"/>}
              {(mode === 'verify' || mode === 'reset') && <div className="mb-5">
                {mode === 'reset' && <label className="mb-2 block text-[12px] font-semibold text-ink">Код з листа</label>}
                <CodeInput value={code} onChange={value=>{setCode(value);resetError('code');}} invalid={Boolean(errors.code)} errorId="one-time-code-error" disabled={pending}/>
                {errors.code && <p id="one-time-code-error" role="alert" className="mt-2 text-[11px] leading-relaxed text-[#d44951]">{errors.code}</p>}
              </div>}
              {mode === 'reset' && <>
                <AuthField id="new-password" label="Новий пароль" autoComplete="new-password" placeholder="Пароль" value={password} onChange={value=>{setPassword(value);resetError('password');}} error={errors.password} showToggle/>
                <AuthField id="confirm-password" label="Повторіть новий пароль" autoComplete="new-password" placeholder="Пароль" value={confirmPassword} onChange={value=>{setConfirmPassword(value);resetError('confirm');}} error={errors.confirm} showToggle/>
              </>}
              {visibleErrors}
              <div className="mt-5"><FormSubmit busy={pending}>{mode === 'verify' ? 'Підтвердити' : mode === 'forgot' ? 'Підтвердити' : 'Змінити пароль'}</FormSubmit></div>
            </form>
          </div>
          {mode === 'verify' && <div className="border-t border-[#efedea] px-4 py-6 text-center text-[12px] text-[#8a8a99]">
            Не отримали код? <button type="button" disabled={resending} onClick={() => {void resend();}} className="font-semibold text-[#ac75dd] hover:underline disabled:opacity-60">{resending ? 'Надсилаємо…' : 'Надіслати повторно'}</button>
          </div>}
        </section>
        {mode === 'verify' && <Link to="/register" className="mt-7 flex items-center justify-center gap-2 text-[12px] font-semibold text-ink hover:text-brand"><ArrowLeft size={15}/> Повернутися до сторінки реєстрації</Link>}
        {(mode === 'forgot' || mode === 'reset') && <Link to="/login" className="mt-7 flex items-center justify-center gap-2 text-[12px] font-semibold text-ink hover:text-brand"><ArrowLeft size={15}/> Повернутися до сторінки авторизації</Link>}
        {mode === 'verify' && dockerHint}
        {mode === 'reset' && dockerHint}
        {mode === 'verify' && errors.email && <p role="alert" className="mt-4 text-center text-xs text-[#d44951]">{errors.email} <Link to="/register" className="underline">Поверніться до реєстрації</Link>.</p>}
        {mode === 'reset' && errors.email && <p role="alert" className="mt-4 text-center text-xs text-[#d44951]">Email відсутній. <Link className="underline" to="/forgot-password">Почніть відновлення знову</Link>.</p>}
      </motion.div>
    </div>}
    <AuthResultDialog open={feedback !== null} {...feedbackProps} onClose={closeFeedback}/>
  </motion.main>;
}
