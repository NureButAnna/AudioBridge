import { Link } from 'react-router-dom';

interface LogoProps { large?: boolean; }
export default function Logo({ large = false }: LogoProps) {
  return (
    <Link to="/" aria-label="AudioBridge — головна" className="inline-flex shrink-0 items-center gap-2.5 text-brand no-underline">
      <svg className={large ? 'h-11 w-11' : 'h-[34px] w-[34px]'} viewBox="0 0 48 48" aria-hidden="true" fill="none">
        <rect width="48" height="48" rx="12" fill="currentColor" />
        <circle cx="24" cy="24" r="15" stroke="white" strokeWidth="1.65" opacity=".95" />
        <path d="M24 10v8M24 30v8M10 24h8M30 24h8" stroke="white" strokeWidth="1.8" strokeLinecap="round" opacity=".7" />
        <path d="M17 26c0-5 3-9 7-9s7 4 7 9M19 29c1.5 2 3 3 5 3s3.5-1 5-3M18 20c1.5-2 3.5-3 6-3s4.5 1 6 3" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="24" cy="24" r="3.1" fill="white" />
      </svg>
      <span className={`font-normal tracking-[-.025em] [font-family:Belanosima,sans-serif] ${large ? 'text-[27px]' : 'text-[24px]'}`}>AudioBridge</span>
    </Link>
  );
}
