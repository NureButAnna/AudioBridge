import { Link } from 'react-router-dom';
import Header from '../components/Header';
export default function NotFound() {
  return <main className="min-h-screen bg-paper"><Header /><section className="container-page flex min-h-[75vh] flex-col items-center justify-center text-center"><p className="text-7xl font-extrabold text-brand">404</p><h1 className="mt-4 text-2xl font-extrabold">Сторінку не знайдено</h1><p className="mt-3 text-sm text-muted">Схоже, це посилання більше не працює.</p><Link className="btn-primary mt-7" to="/">На головну</Link></section></main>;
}
