// ============================================================================
// Aplicação Principal — Dra. Laís Jokácia (Landing + Agendamento + Painel + Paciente)
// ============================================================================

import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Lenis from 'lenis';
import { RouterProvider, matchRoutePattern, useRouter } from './lib/router';
import { authApi } from './lib/clinicApi';
import { ToastProvider } from './components/ui/primitives';

// Landing Page Original
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Marquee } from './components/Marquee';
import { About } from './components/About';
import { Services } from './components/Services';
import { HowItWorks } from './components/HowItWorks';
import { OnlineConsult } from './components/OnlineConsult';
import { Content } from './components/Content';
import { Recognize } from './components/Recognize';
import { FAQ } from './components/FAQ';
import { FinalCTA } from './components/FinalCTA';
import { Footer } from './components/Footer';
import { SectionDivider } from './components/SectionDivider';
import { WhatsAppFloat } from './components/WhatsAppFloat';
import { CustomCursor } from './components/CustomCursor';

// Fluxo Público e LGPD
import { PublicBookingPage } from './pages/public/PublicBookingPage';
import { ManageAppointmentPage } from './pages/public/ManageAppointmentPage';
import { PrivacyPolicyPage, TermsOfUsePage } from './pages/public/LegalPages';

// Autenticação & Área do Paciente
import {
  PatientLoginPage,
  PatientPortalPage,
  StaffLoginPage,
} from './pages/auth/AuthAndPortalPages';

// Painel da Médica & Secretaria
import { DashboardPage } from './pages/panel/DashboardPage';
import { AgendaPage } from './pages/panel/AgendaPage';
import { AvailabilityPage } from './pages/panel/AvailabilityPage';
import { PatientDetailPage, PatientsPage } from './pages/panel/PatientsPages';
import { ClinicalRecordPage, ClinicalTemplatesPage } from './pages/panel/ClinicalPages';
import { SettingsPage, WaitlistPage } from './pages/panel/WaitlistAndSettingsPages';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const LandingHomePage: React.FC = () => {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (prefersReducedMotion) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return (
    <div className="min-h-screen bg-noir text-ink-light selection:bg-gold/30 selection:text-ink-light">
      <CustomCursor />
      <Navbar />

      <main>
        <Hero />
        <Marquee />
        <SectionDivider from="dark" to="cream" />
        <About />
        <SectionDivider from="cream" to="dark" />
        <Services />
        <HowItWorks />
        <OnlineConsult />
        <SectionDivider from="dark" to="cream" />
        <Content />
        <SectionDivider from="cream" to="dark" />
        <Recognize />
        <FAQ />
        <FinalCTA />
      </main>

      <Footer />
      <WhatsAppFloat />
    </div>
  );
};

const AppRoutes: React.FC = () => {
  const { pathname, navigate } = useRouter();

  // Caso o link mágico ou recuperação de senha do Supabase redirecione para a raiz "/"
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash.includes('type=recovery')) {
      navigate('/painel/entrar?reset=1', { replace: true });
      return;
    }
    const hasAuthCallback =
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('token_hash=') ||
      window.location.search.includes('code=');
    if (hasAuthCallback && (pathname === '/' || pathname === '')) {
      authApi.syncSupabasePatientSession().then((synced) => {
        if (synced?.role === 'paciente') {
          navigate('/paciente', { replace: true });
        }
      });
    }
  }, [pathname, navigate]);

  if (pathname === '/' || pathname === '') {
    return <LandingHomePage />;
  }

  if (matchRoutePattern('/agendar', pathname)) {
    return <PublicBookingPage />;
  }

  const manageMatch = matchRoutePattern('/consulta/:token', pathname);
  if (manageMatch) {
    return <ManageAppointmentPage token={manageMatch.token} />;
  }

  if (matchRoutePattern('/privacidade', pathname)) {
    return <PrivacyPolicyPage />;
  }

  if (matchRoutePattern('/termos', pathname)) {
    return <TermsOfUsePage />;
  }

  if (matchRoutePattern('/paciente/entrar', pathname)) {
    return <PatientLoginPage />;
  }

  if (matchRoutePattern('/paciente', pathname)) {
    return <PatientPortalPage />;
  }

  if (matchRoutePattern('/painel/entrar', pathname)) {
    return <StaffLoginPage />;
  }

  if (matchRoutePattern('/painel', pathname)) {
    return <DashboardPage />;
  }

  if (matchRoutePattern('/painel/agenda', pathname)) {
    return <AgendaPage />;
  }

  if (matchRoutePattern('/painel/disponibilidade', pathname)) {
    return <AvailabilityPage />;
  }

  if (matchRoutePattern('/painel/pacientes', pathname)) {
    return <PatientsPage />;
  }

  const patientMatch = matchRoutePattern('/painel/pacientes/:id', pathname);
  if (patientMatch) {
    return <PatientDetailPage patientId={patientMatch.id} />;
  }

  const recordMatch = matchRoutePattern('/painel/consultas/:id/ficha', pathname);
  if (recordMatch) {
    return <ClinicalRecordPage appointmentId={recordMatch.id} />;
  }

  if (matchRoutePattern('/painel/modelos-ficha', pathname)) {
    return <ClinicalTemplatesPage />;
  }

  if (matchRoutePattern('/painel/lista-espera', pathname)) {
    return <WaitlistPage />;
  }

  if (matchRoutePattern('/painel/configuracoes', pathname)) {
    return <SettingsPage />;
  }

  return <LandingHomePage />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider>
          <AppRoutes />
        </RouterProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
};

export default App;
