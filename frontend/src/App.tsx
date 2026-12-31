import React, { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { FooterBar, TopNavBar } from '@/components/layout/AppShell.tsx';
import { AuthMorphToastHost } from '@/components/effects/AuthMorphToast.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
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
import { LoginHistoryPage } from '@db/LoginHistoryPage.tsx';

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

function RequireAuth({ children }: { children: React.ReactElement }) {
  const { user } = useTelemetry();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthMorphToastHost />
      <Routes>
        <Route path="/" element={<RequireAuth><LandingPage /></RequireAuth>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login-history" element={<LoginHistoryPage />} />
        <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
        <Route path="/analytics" element={<RequireAuth><AnalyticsPage /></RequireAuth>} />
        <Route path="/wells" element={<RequireAuth><WellsPage /></RequireAuth>} />
        <Route path="/equipment" element={<RequireAuth><EquipmentPage /></RequireAuth>} />
        <Route path="/alarms" element={<RequireAuth><AlarmsPage /></RequireAuth>} />
        <Route path="/topology" element={<RequireAuth><TopologyPage /></RequireAuth>} />
        <Route path="/reports" element={<RequireAuth><ReportsPage /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
        <Route path="*" element={<RequireAuth><NotFoundPage /></RequireAuth>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
