import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LanguageToggle } from './components/LanguageToggle';
import { MovieDetailDrawer } from './components/MovieDetailDrawer';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { MovieGraphProvider, useMovieGraph } from './context/MovieGraphContext';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { ModelLabPage } from './pages/ModelLabPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { UniversePage } from './pages/UniversePage';

function AppShell() {
  const { t } = useMovieGraph();
  const location = useLocation();
  const isUniverse = location.pathname === '/universe';

  return (
    <div className="min-h-screen bg-[#07090F] text-slate-100 flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<DiscoveryPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/recommendations" element={<RecommendationsPage />} />
          <Route path="/universe" element={<UniversePage />} />
          <Route path="/model-lab" element={<ModelLabPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!isUniverse && (
        <footer className="border-t border-white/10 bg-[#07090F]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-5 lg:px-10">
            <span className="text-xs text-slate-400">{t.common.footerNote}</span>
            <LanguageToggle />
          </div>
        </footer>
      )}
      <MovieDetailDrawer />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MovieGraphProvider>
        <AppShell />
      </MovieGraphProvider>
    </BrowserRouter>
  );
}
