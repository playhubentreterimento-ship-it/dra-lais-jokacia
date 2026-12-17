import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import { CONTENT } from '../content';
import { getPrimaryBookingHref, getPrimaryCtaLabel } from '../config';
import { Link } from '../lib/router';
import { MagneticButton } from './MagneticButton';

export const Navbar: React.FC = () => {
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const sectionIds = ['sobre', 'atendimento', 'como-funciona', 'conteudo', 'faq'];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean) as HTMLElement[];

    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(`#${entry.target.id}`);
          }
        });
      },
      {
        rootMargin: '-35% 0px -50% 0px',
        threshold: 0.02,
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      {/* Top fine gold progress bar */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 z-[70] h-[2px] origin-left bg-brand-gold shadow-[0_0_10px_rgba(212,185,138,0.8)]"
      />

      <header
        className={`fixed top-0 left-0 right-0 z-[60] transition-all duration-500 ${
          scrolled
            ? 'bg-noir/90 backdrop-blur-xl border-b border-gold/15 py-2.5 shadow-[0_10px_34px_rgba(0,0,0,0.45)]'
            : 'bg-gradient-to-b from-noir/90 via-noir/55 to-transparent py-4 sm:py-5'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
          {/* Brand Logo */}
          <a
            href="#topo"
            onClick={(e) => handleAnchorClick(e, '#topo')}
            aria-label="Dra. Laís Jokácia — Voltar ao topo"
            className="group flex items-center gap-3"
          >
            <img
              src="/assets/logo-monograma.png"
              alt="Monograma LJ Dra. Laís Jokácia"
              width={44}
              height={30}
              className={`w-auto object-contain transition-all duration-300 ${
                scrolled ? 'h-8' : 'h-9 sm:h-10'
              }`}
            />
            <div className="flex flex-col">
              <span className="font-serif text-base sm:text-lg tracking-[0.18em] uppercase text-ink-light leading-none">
                Laís Jokácia
              </span>
              <span className="mt-1 text-[10px] tracking-[0.22em] uppercase text-gold/85 leading-none">
                Clínica Geral
              </span>
            </div>
          </a>

          {/* Desktop Navigation */}
          <nav aria-label="Navegação principal" className="hidden lg:flex items-center gap-8">
            {CONTENT.nav.links.map((item) => {
              const isActive = activeSection === item.href;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleAnchorClick(e, item.href)}
                  className={`relative py-1 text-xs font-medium uppercase tracking-[0.18em] transition-colors duration-300 ${
                    isActive ? 'text-gold-light' : 'text-ink-mutedDark hover:text-ink-light'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute -bottom-0.5 left-0 h-[1px] bg-brand-gold transition-all duration-300 ${
                      isActive ? 'w-full opacity-100' : 'w-0 opacity-0'
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          {/* Desktop CTA & Access Links */}
          <div className="hidden lg:flex items-center gap-4">
            <Link
              to="/paciente/entrar"
              className="text-[11px] font-medium uppercase tracking-[0.18em] text-ink-mutedDark hover:text-gold-light transition-colors"
            >
              Área do Paciente
            </Link>
            <MagneticButton href={getPrimaryBookingHref()} external={false} size="sm" strength={0.18}>
              <span>{getPrimaryCtaLabel('short')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </MagneticButton>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="flex lg:hidden h-11 w-11 items-center justify-center rounded-full border border-gold/25 bg-noir-elevated/80 text-gold-light"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[58] flex flex-col justify-between bg-noir/98 px-6 pt-28 pb-10 backdrop-blur-2xl lg:hidden"
          >
            <nav aria-label="Menu mobile" className="flex flex-col gap-5">
              {CONTENT.nav.links.map((item, idx) => (
                <motion.a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleAnchorClick(e, item.href)}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="border-b border-gold/15 pb-4 font-serif text-3xl text-ink-light hover:text-gold"
                >
                  {item.label}
                </motion.a>
              ))}
            </nav>

            <div className="space-y-4">
              <MagneticButton href={getPrimaryBookingHref()} external={false} size="md" className="w-full">
                <span>{getPrimaryCtaLabel('short')}</span>
                <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
              <div className="flex items-center justify-center gap-4 text-xs uppercase tracking-[0.16em] text-gold/80">
                <Link to="/paciente/entrar" onClick={() => setMobileMenuOpen(false)}>
                  Área do Paciente
                </Link>
                <span>·</span>
                <Link to="/painel/entrar" onClick={() => setMobileMenuOpen(false)}>
                  Painel Médico
                </Link>
              </div>
              <p className="text-center text-xs tracking-[0.2em] uppercase text-ink-mutedDark">
                {CONTENT.brand.role} · {CONTENT.brand.city}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
