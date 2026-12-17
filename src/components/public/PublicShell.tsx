// ============================================================================
// Shell Editorial Dark Noir (#0B0A09 + Champagne Gold #D4B98A)
// Usado nas páginas públicas (/agendar, /consulta/:token, /privacidade, /termos, /paciente)
// Mesma identidade visual, monograma LJ, tipografia e rodapé com CRM dinâmico.
// ============================================================================

import React from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '../../lib/router';
import { clinicApi } from '../../lib/clinicApi';
import { getCrmFooterText } from '../../lib/messaging';

export const PublicShell: React.FC<{
  children: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}> = ({ children, backHref = '/', backLabel = 'Voltar ao início', rightSlot }) => {
  const { data: settings } = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: () => clinicApi.getSettings(),
  });

  const crmText = getCrmFooterText(settings);
  const year = new Date().getFullYear();

  return (
    <div className="relative min-h-screen bg-noir text-ink-light selection:bg-gold/30 selection:text-ink-light flex flex-col justify-between overflow-x-hidden">
      {/* Ambient golden glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 right-[-12%] h-[520px] w-[520px] rounded-full opacity-55 blur-[135px]"
        style={{
          background:
            'radial-gradient(circle, rgba(212,185,138,0.24) 0%, rgba(168,139,90,0.08) 50%, rgba(11,10,9,0) 75%)',
        }}
      />

      {/* Monogram watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed left-[-6%] bottom-[-6%] z-0 opacity-[0.03]"
      >
        <img
          src="/assets/logo-monograma.png"
          alt=""
          width={560}
          height={380}
          className="w-[420px] lg:w-[560px] object-contain"
        />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-gold/15 bg-noir/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-8 py-3.5">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/assets/logo-monograma.png"
              alt="Monograma LJ Dra. Laís Jokácia"
              width={40}
              height={28}
              className="h-8 w-auto object-contain"
            />
            <div className="flex flex-col">
              <span className="font-serif text-base sm:text-lg tracking-[0.18em] uppercase text-ink-light leading-none">
                Laís Jokácia
              </span>
              <span className="mt-1 text-[10px] tracking-[0.22em] uppercase text-gold/85 leading-none">
                Clínica Geral · Dourados-MS
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3 sm:gap-5">
            {rightSlot}
            <Link
              to={backHref}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-noir-elevated/80 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.15em] text-ink-mutedDark hover:border-gold/55 hover:text-gold-light transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-gold" />
              <span className="hidden sm:inline">{backLabel}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full mx-auto max-w-5xl px-4 sm:px-8 py-8 sm:py-14">
        {children}
      </main>

      {/* Footer com CRM dinâmico e links LGPD */}
      <footer className="relative z-10 border-t border-gold/15 bg-[#080706] py-8 text-xs text-ink-mutedDark">
        <div className="mx-auto max-w-6xl px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 text-center sm:text-left">
            <span className="font-serif text-sm text-ink-light">
              Dra. Laís Jokácia · Médica Clínica Geral · {crmText}
            </span>
            <span className="hidden sm:inline text-gold/40">·</span>
            <span className="inline-flex items-center gap-1 text-[11px] text-gold/85">
              <ShieldCheck className="h-3.5 w-3.5" />
              Dados protegidos (LGPD)
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px]">
            <Link to="/privacidade" className="hover:text-gold-light underline decoration-gold/30">
              Política de Privacidade
            </Link>
            <Link to="/termos" className="hover:text-gold-light underline decoration-gold/30">
              Termos de Uso
            </Link>
            <Link to="/paciente/entrar" className="hover:text-gold-light">
              Área do Paciente
            </Link>
            <span className="text-ink-mutedDark/60">© {year}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
