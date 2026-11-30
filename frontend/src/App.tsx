import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';
import WorkspacePage from './pages/WorkspacePage';
import UploadPage from './pages/UploadPage';
import ProjectPage from './pages/ProjectPage';
import NotFound from './pages/NotFound';
import SettingsPage from './pages/SettingsPage';
import { hasSession } from './lib/api';

function Protected({children}: {children: ReactNode}) {
  const [authenticated, setAuthenticated] = useState(hasSession);
  useEffect(() => {
    const sync = () => setAuthenticated(hasSession());
    window.addEventListener('audiobridge-auth-change', sync);
    return () => window.removeEventListener('audiobridge-auth-change', sync);
  }, []);
  if (!authenticated) {
    const dest = window.location.pathname;
    return <Navigate to={`/login?next=${encodeURIComponent(dest)}`} replace/>;
  }
  return <>{children}</>;
}

export default function App() {
  const location = useLocation();
  return <AnimatePresence mode="wait" initial={false}>
    <Routes location={location} key={location.pathname}>
      <Route path="/" element={<LandingPage/>}/>
      <Route path="/register" element={<AuthPage mode="register"/>}/>
      <Route path="/login" element={<AuthPage mode="login"/>}/>
      <Route path="/verify" element={<AuthPage mode="verify"/>}/>
      <Route path="/forgot-password" element={<AuthPage mode="forgot"/>}/>
      <Route path="/reset-password" element={<AuthPage mode="reset"/>}/>
      <Route path="/settings" element={<Protected><SettingsPage/></Protected>}/>
      <Route path="/workspace" element={<Protected><WorkspacePage/></Protected>}/>
      <Route path="/upload" element={<Protected><UploadPage/></Protected>}/>
      <Route path="/projects/new" element={<Protected><UploadPage/></Protected>}/>
      <Route path="/projects/:id" element={<Protected><ProjectPage/></Protected>}/>
      <Route path="*" element={<NotFound/>}/>
    </Routes>
  </AnimatePresence>;
}
