import React from 'react';
import { Instagram, MessageCircle, ArrowUpRight } from 'lucide-react';
import { CONTENT } from '../content';
import { SITE_CONFIG, getCrmDisplay, getWhatsAppUrl } from '../config';
import { Link } from '../lib/router';

export const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();

  const handleAnchor = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const el = document.querySelector(href);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className="relative w-full border-t border-gold/20 bg-[#080706] pt-16 pb-24 sm:pb-14 text-ink-light">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-12 border-b border-gold/15">
          {/* Brand Full Logo & Credentials */}
          <div className="md:col-span-5 flex flex-col items-start">
            <img
              src="/assets/logo-lj.png"
              alt="Logo completo Dra. Laís Jokácia"
              width={180}
              height={162}
              loading="lazy"
              className="h-24 w-auto object-contain"
            />
            <p className="mt-4 font-serif text-xl text-ink-light">
              Dra. Laís Jokácia · Médica Clínica Geral · {getCrmDisplay()}
            </p>
            <p className="mt-1.5 text-xs uppercase tracking-[0.2em] text-gold/80">
              Dourados-MS · Online e Presencial
            </p>
          </div>

          {/* Navigation Links */}
          <div className="md:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
              Navegação
            </p>
            <ul className="mt-4 space-y-2.5">
              {CONTENT.nav.links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={(e) => handleAnchor(e, link.href)}
                    className="text-sm text-ink-mutedDark hover:text-gold-light transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Direct Channels */}
          <div className="md:col-span-3">
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
              Contato & Conteúdo
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <a
                href={SITE_CONFIG.INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="interactive"
                className="group inline-flex items-center gap-2.5 text-sm text-ink-mutedDark hover:text-gold-light transition-colors"
              >
                <Instagram className="h-4 w-4 text-gold" />
                <span>Instagram {SITE_CONFIG.INSTAGRAM_HANDLE}</span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
              </a>
              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="interactive"
                className="group inline-flex items-center gap-2.5 text-sm text-ink-mutedDark hover:text-gold-light transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-gold" />
                <span>WhatsApp Direto</span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
              </a>
            </div>
          </div>
        </div>

        {/* Ethical Disclaimer, Legal Links & Copyright */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-mutedDark/75">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4">
            <p>{CONTENT.footer.disclaimer}</p>
            <Link to="/privacidade" className="underline decoration-gold/30 hover:text-gold-light">
              Política de Privacidade (LGPD)
            </Link>
            <Link to="/termos" className="underline decoration-gold/30 hover:text-gold-light">
              Termos de Uso
            </Link>
            <Link to="/painel/entrar" className="hover:text-gold-light">
              Acesso Médico
            </Link>
          </div>
          <p>
            © {currentYear} Dra. Laís Jokácia. {CONTENT.footer.rights}
          </p>
        </div>
      </div>
    </footer>
  );
};
