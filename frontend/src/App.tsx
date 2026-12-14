import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { FooterBar, TopNavBar } from '@/components/layout/AppShell.tsx';
import { AlarmsPage } from '@/pages/monitoring/AlarmsPage.tsx';
import { AnalyticsPage } from '@/pages/monitoring/AnalyticsPage.tsx';
import { DashboardPage } from '@/pages/monitoring/DashboardPage.tsx';
import { EquipmentPage } from '@/pages/monitoring/EquipmentPage.tsx';
import { LandingPage } from '@/pages/public/LandingPage.tsx';
import { LoginPage } from '@/pages/public/LoginPage.tsx';
import { ReportsPage } from '@/pages/management/ReportsPage.tsx';
import { SettingsPage } from '@/pages/management/SettingsPage.tsx';
import { TopologyPage } from '@/pages/monitoring/TopologyPage.tsx';
import { WellsPage } from '@/pages/monitoring/WellsPage.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col ongc-wave-bg text-[var(--ongc-ink)]">
      <TopNavBar />
      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-24 flex flex-col items-start justify-center gap-5">
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--ongc-coral)]">
          404 · TELEMETRY ROUTE NOT FOUND
        </span>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
          This ONGC console view does not exist.
        </h1>
        <p className="text-base text-[var(--ongc-muted)] max-w-xl">
          Verify the route path or return to the primary overview or live production dashboard.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Return to Dashboard
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-medium border border-[var(--ongc-coral)]"
          >
            Overview Landing
          </Link>
        </div>
      </main>
      <FooterBar />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/wells" element={<WellsPage />} />
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/alarms" element={<AlarmsPage />} />
        <Route path="/topology" element={<TopologyPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
