// ============================================================================
// Layout do Painel Clínico & Administrativo — Dra. Laís Jokácia
// Especificação visual:
//   - Sidebar escura (#0B0A09) com o monograma LJ
//   - Área de trabalho em creme (#F6EFE6) com superfícies brancas, acentos
//     dourados (#D4B98A) e rosé (#E9CFC6), e modo escuro opcional.
//   - Tipografia serifada só em títulos e sans-serif (Manrope) em todo o resto.
//   - 100% responsivo (menu mobile rápido para uso entre atendimentos).
//   - Secretaria vê apenas agenda, pacientes e lista de espera (sem modelos de ficha ou auditoria).
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Clock4,
  Users,
  ClipboardList,
  FileStack,
  Settings,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouter } from '../../lib/router';
import { authApi, clinicApi, getCurrentSessionUser } from '../../lib/clinicApi';
import { Badge } from '../ui/primitives';
import type { AuthSessionUser } from '../../types/domain';

export const PanelLayout: React.FC<{
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ children, title, subtitle, actions }) => {
  const { pathname, navigate } = useRouter();
  const [user, setUser] = useState<AuthSessionUser | null>(() => getCurrentSessionUser());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('dra_lais_panel_dark') === '1';
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: () => clinicApi.getSettings(),
  });

  useEffect(() => {
    const current = getCurrentSessionUser();
    setUser(current);
    if (!current || (current.role !== 'admin' && current.role !== 'secretaria')) {
      navigate('/painel/entrar', { replace: true });
      return;
    }
    if (current.role === 'admin' && !current.mfa_verified) {
      navigate('/painel/entrar', { replace: true });
    }
  }, [pathname, navigate]);

  const toggleDark = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('dra_lais_panel_dark', next ? '1' : '0');
      }
      return next;
    });
  };

  if (!user || (user.role === 'admin' && !user.mfa_verified)) {
    return null;
  }

  const isAdmin = user.role === 'admin';

  const navItems = [
    { to: '/painel', label: 'Visão Geral', icon: LayoutDashboard, show: true },
    { to: '/painel/agenda', label: 'Agenda', icon: CalendarDays, show: true },
    { to: '/painel/disponibilidade', label: 'Disponibilidade & Feriados', icon: Clock4, show: isAdmin },
    { to: '/painel/pacientes', label: 'Pacientes', icon: Users, show: true },
    { to: '/painel/lista-espera', label: 'Lista de Espera', icon: ClipboardList, show: true },
    { to: '/painel/modelos-ficha', label: 'Modelos de Ficha', icon: FileStack, show: isAdmin },
    { to: '/painel/configuracoes', label: 'Configurações', icon: Settings, show: isAdmin },
  ].filter((item) => item.show);

  const handleLogout = async () => {
    await authApi.signOut();
    navigate('/painel/entrar', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B0A09] text-[#F5EFE6] px-4 py-5">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-2 pb-5 border-b border-gold/15">
          <Link to="/painel" className="flex items-center gap-3">
            <img
              src="/assets/logo-monograma.png"
              alt="Monograma LJ"
              width={36}
              height={25}
              className="h-7 w-auto object-contain"
            />
            <div>
              <p className="font-serif text-base tracking-[0.14em] uppercase text-ink-light leading-none">
                Dra. Laís Jokácia
              </p>
              <p className="mt-1 text-[10px] tracking-[0.18em] uppercase text-gold/85 leading-none">
                {isAdmin ? 'Painel Clínico' : 'Recepção'}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1 text-ink-mutedDark hover:text-ink-light"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status da Agenda Pública */}
        <div className="mt-4 mx-1 rounded-xl border border-gold/20 bg-[#151311] px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#B8AE9F]">Agenda pública</span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                settings?.agenda_aberta ? 'text-emerald-400' : 'text-gold-light'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  settings?.agenda_aberta ? 'bg-emerald-400' : 'bg-gold'
                }`}
              />
              {settings?.agenda_aberta ? 'Aberta' : 'Lista de espera'}
            </span>
          </div>
          <Link
            to="/agendar"
            target="_blank"
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-gold hover:text-gold-light"
          >
            <span>Ver página /agendar</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        {/* Navegação */}
        <nav className="mt-5 space-y-1" aria-label="Menu do painel">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.to === '/painel'
                ? pathname === '/painel'
                : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-gold/25 to-gold/10 text-gold-light border border-gold/30'
                    : 'text-[#B8AE9F] hover:bg-white/5 hover:text-[#F5EFE6]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-gold" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Usuário Logado & Rodapé da Sidebar */}
      <div className="border-t border-gold/15 pt-4 space-y-3">
        <div className="px-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-ink-light truncate">{user.full_name}</p>
            {isAdmin && (
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400" title="2FA verificado">
                <ShieldCheck className="h-3.5 w-3.5" />
                2FA
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#9D9385] truncate">{user.email}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleDark}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-gold/20 bg-[#151311] px-3 py-2 text-xs text-[#D5CCBE] hover:border-gold/45"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 text-gold" /> : <Moon className="h-3.5 w-3.5 text-gold" />}
            <span>{darkMode ? 'Modo Creme' : 'Modo Escuro'}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sair do painel"
            className="inline-flex items-center justify-center rounded-xl border border-gold/20 bg-[#151311] p-2 text-[#D5CCBE] hover:text-rose-soft hover:border-rose-soft/40"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen flex bg-[#F6EFE6] dark:bg-[#110F0D] text-[#1C1816] dark:text-[#F5EFE6] font-sans transition-colors duration-150">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen border-r border-gold/20">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
              {sidebarContent}
            </div>
          </div>
        )}

        {/* Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Topbar */}
          <header className="sticky top-0 z-30 border-b border-[#E4D9CA] dark:border-gold/15 bg-[#F6EFE6]/90 dark:bg-[#110F0D]/90 backdrop-blur-md px-4 sm:px-8 py-4">
            <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Abrir navegação"
                  className="lg:hidden rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-white dark:bg-[#181512] p-2"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="font-serif text-2xl sm:text-3xl font-medium leading-tight truncate">
                      {title}
                    </h1>
                    {!isAdmin && <Badge tone="rose">Perfil Secretaria (sem acesso clínico)</Badge>}
                  </div>
                  {subtitle && (
                    <p className="text-xs sm:text-sm text-[#6B5F55] dark:text-[#B8AE9F] truncate">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>

              {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
            </div>
          </header>

          {/* Main Area */}
          <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8">
            <div className="mx-auto max-w-7xl">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
};
