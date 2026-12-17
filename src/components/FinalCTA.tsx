import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUpRight, CheckCircle2, Sparkles } from 'lucide-react';
import { CONTENT } from '../content';
import {
  getCrmDisplay,
  getPrimaryBookingHref,
  getPrimaryCtaLabel,
  getWhatsAppUrl,
  isPreLancamento,
} from '../config';
import { MagneticButton } from './MagneticButton';
import { StarOrnament } from './StarOrnament';

export const FinalCTA: React.FC = () => {
  const pre = isPreLancamento();
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 2) {
      setError('Por favor, informe seu nome para personalizar sua mensagem.');
      return;
    }
    setError('');
    setSubmitted(true);
    const url = getWhatsAppUrl({
      nome: nome.trim(),
      whatsapp: whatsapp.trim(),
      objetivo: objetivo.trim(),
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <section className="relative w-full overflow-hidden border-t border-gold/15 bg-noir py-24 sm:py-36 text-ink-light">
      {/* Slow moving golden aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 h-[560px] w-[720px] rounded-full opacity-70 blur-[140px] animate-aura-slow"
        style={{
          background:
            'radial-gradient(circle, rgba(212,185,138,0.28) 0%, rgba(168,139,90,0.10) 52%, rgba(11,10,9,0) 76%)',
        }}
      />

      {/* Giant Monogram Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-[-8%] bottom-[-6%] opacity-[0.035]"
      >
        <img
          src="/assets/logo-monograma.png"
          alt=""
          width={620}
          height={424}
          loading="lazy"
          className="w-[460px] lg:w-[620px] object-contain"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-5 sm:px-8">
        <div className="flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-noir-elevated/85 px-4 py-1.5">
            <StarOrnament size={12} className="text-gold-light" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-light">
              {pre ? CONTENT.finalCta.eyebrowPre : CONTENT.finalCta.eyebrowActive}
            </span>
          </div>

          <h2 className="mt-6 font-serif font-medium text-[44px] sm:text-[64px] lg:text-[78px] leading-[1.04] tracking-[-0.01em] text-ink-light">
            {CONTENT.finalCta.headlineBefore}{' '}
            <span className="font-script font-normal text-[1.18em] text-gold-gradient">
              {CONTENT.finalCta.headlineScript}
            </span>
          </h2>

          <p className="mt-5 max-w-[54ch] text-base sm:text-lg leading-[1.7] text-ink-mutedDark">
            {pre ? CONTENT.finalCta.subtextPre : CONTENT.finalCta.subtextActive}
          </p>

          {/* Direct Large Magnetic CTA Button -> /agendar */}
          <div className="mt-9 w-full sm:w-auto">
            <MagneticButton
              href={getPrimaryBookingHref()}
              external={false}
              size="lg"
              className="w-full sm:w-auto"
            >
              <span>{getPrimaryCtaLabel('long')}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </MagneticButton>
          </div>

          <p className="mt-4 text-xs font-medium uppercase tracking-[0.2em] text-gold/85">
            {CONTENT.finalCta.locationNote} · {getCrmDisplay()}
          </p>
        </div>

        {/* Visual Static Waitlist / Personalized WhatsApp Form (100% front-end, zero backend) */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.75, delay: 0.15 }}
          className="mx-auto mt-16 max-w-2xl rounded-[32px] border border-gold/25 bg-noir-elevated/85 p-6 sm:p-10 shadow-[0_30px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl"
        >
          <div className="flex items-center justify-between border-b border-gold/15 pb-4">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-gold" />
              <h3 className="font-serif text-2xl text-ink-light">
                {pre ? CONTENT.finalCta.formTitlePre : CONTENT.finalCta.formTitleActive}
              </h3>
            </div>
            <span className="text-[10.5px] uppercase tracking-[0.2em] text-gold/80 hidden sm:inline">
              Via WhatsApp
            </span>
          </div>

          <AnimatePresence mode="wait">
            {submitted ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="py-8 text-center"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold-light">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h4 className="mt-4 font-serif text-3xl text-ink-light">
                  Mensagem preparada com carinho.
                </h4>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-mutedDark">
                  Abrimos seu WhatsApp com seus dados preenchidos para concluir o envio diretamente para a equipe da Dra. Laís.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                  <a
                    href={getWhatsAppUrl({ nome, whatsapp, objetivo })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-gold/45 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-gold-light hover:bg-gold/10"
                  >
                    <span>Abrir WhatsApp novamente</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="text-xs uppercase tracking-[0.16em] text-ink-mutedDark hover:text-ink-light"
                  >
                    Editar informações
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onSubmit={handleSubmit}
                noValidate
                className="mt-6 space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="wl-nome"
                      className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
                    >
                      {CONTENT.finalCta.formFields.nameLabel} *
                    </label>
                    <input
                      id="wl-nome"
                      type="text"
                      value={nome}
                      onChange={(e) => {
                        setNome(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder={CONTENT.finalCta.formFields.namePlaceholder}
                      className="w-full rounded-xl border border-gold/20 bg-noir/80 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="wl-phone"
                      className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
                    >
                      {CONTENT.finalCta.formFields.phoneLabel}
                    </label>
                    <input
                      id="wl-phone"
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder={CONTENT.finalCta.formFields.phonePlaceholder}
                      className="w-full rounded-xl border border-gold/20 bg-noir/80 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="wl-goal"
                    className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
                  >
                    {CONTENT.finalCta.formFields.goalLabel}
                  </label>
                  <input
                    id="wl-goal"
                    type="text"
                    value={objetivo}
                    onChange={(e) => setObjetivo(e.target.value)}
                    placeholder={CONTENT.finalCta.formFields.goalPlaceholder}
                    className="w-full rounded-xl border border-gold/20 bg-noir/80 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none transition-colors"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs text-rose-soft">
                    {error}
                  </p>
                )}

                <div className="pt-1">
                  <MagneticButton type="submit" size="md" className="w-full">
                    <span>
                      {pre ? 'Entrar na lista de espera via WhatsApp' : 'Continuar no WhatsApp'}
                    </span>
                    <ArrowUpRight className="h-4 w-4" />
                  </MagneticButton>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </section>
  );
};
