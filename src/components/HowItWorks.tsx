import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { MessageCircle, Video, FileCheck2, RefreshCw } from 'lucide-react';
import { CONTENT } from '../content';
import { StarOrnament } from './StarOrnament';

const StepAbstractArtwork: React.FC<{ activeIndex: number }> = ({ activeIndex }) => {
  return (
    <div className="relative flex h-[380px] sm:h-[440px] w-full items-center justify-center overflow-hidden rounded-[32px] border border-gold/25 bg-noir-elevated p-8 shadow-[0_30px_90px_rgba(0,0,0,0.65)]">
      {/* Ambient gold glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(212,185,138,0.18) 0%, rgba(11,10,9,0) 70%)',
        }}
      />

      <StarOrnament size={16} className="absolute top-7 right-7 text-gold/70" />
      <StarOrnament size={12} className="absolute bottom-7 left-7 text-gold/50" delayMs={900} />

      <AnimatePresence mode="wait">
        {activeIndex === 0 && (
          <motion.div
            key="step-0"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center text-center max-w-xs"
          >
            <div className="relative flex h-36 w-36 items-center justify-center">
              <span className="absolute inset-0 rounded-full border border-gold/25 animate-ping opacity-20" />
              <span className="absolute inset-3 rounded-full border border-gold/35" />
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gold/15 border border-gold-light/50 text-gold-light">
                <MessageCircle className="h-8 w-8 stroke-[1.4]" />
              </div>
            </div>
            <span className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
              Passo 01 · Primeiro Contato
            </span>
            <p className="mt-2 font-serif italic text-2xl text-ink-light">
              “Uma conversa direta, acolhedora e sem burocracia.”
            </p>
          </motion.div>
        )}

        {activeIndex === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center text-center max-w-xs"
          >
            <div className="relative flex h-36 w-48 items-center justify-center">
              <div className="h-28 w-28 -mr-6 rounded-full border border-gold-light/50 bg-gold/10 backdrop-blur-sm flex items-center justify-center">
                <Video className="h-7 w-7 text-gold-light stroke-[1.4]" />
              </div>
              <div className="h-28 w-28 -ml-6 rounded-full border border-gold/35 bg-noir/60 backdrop-blur-sm flex items-center justify-center">
                <span className="font-serif italic text-xl text-gold-light">Escuta</span>
              </div>
            </div>
            <span className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
              Passo 02 · Anamnese sem pressa
            </span>
            <p className="mt-2 font-serif italic text-2xl text-ink-light">
              “Online ou presencial, sua história guia toda a investigação.”
            </p>
          </motion.div>
        )}

        {activeIndex === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center text-center max-w-xs"
          >
            <div className="w-60 rounded-2xl border border-gold/35 bg-noir/80 p-5 text-left shadow-lg">
              <div className="flex items-center justify-between border-b border-gold/20 pb-2.5">
                <span className="text-[10px] uppercase tracking-[0.2em] text-gold">
                  Plano Individual
                </span>
                <FileCheck2 className="h-4 w-4 text-gold-light" />
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-2 w-4/5 rounded-full bg-gold/40" />
                <div className="h-2 w-3/5 rounded-full bg-gold/25" />
                <div className="h-2 w-full rounded-full bg-gold/15" />
              </div>
              <p className="mt-3.5 font-serif italic text-sm text-gold-light">
                Rotina + Exames quando indicados
              </p>
            </div>
            <span className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
              Passo 03 · Clareza Clínica
            </span>
            <p className="mt-2 font-serif italic text-2xl text-ink-light">
              “Condutas possíveis para a sua vida real.”
            </p>
          </motion.div>
        )}

        {activeIndex === 3 && (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center text-center max-w-xs"
          >
            <div className="relative flex h-36 w-36 items-center justify-center">
              <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#D4B98A"
                  strokeWidth="1.2"
                  strokeDasharray="6 6"
                  opacity="0.55"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="36"
                  fill="none"
                  stroke="#E8D5A8"
                  strokeWidth="1.5"
                />
              </svg>
              <RefreshCw className="h-8 w-8 text-gold-light stroke-[1.4]" />
            </div>
            <span className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
              Passo 04 · Continuidade
            </span>
            <p className="mt-2 font-serif italic text-2xl text-ink-light">
              “Cuidado que acompanha sua evolução de perto.”
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const HowItWorks: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const stepsContainerRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const prefersReducedMotion = useReducedMotion();
  const [activeStep, setActiveStep] = useState(0);

  const { scrollYProgress } = useScroll({
    target: stepsContainerRef,
    offset: ['start 70%', 'end 55%'],
  });

  const lineScaleY = useTransform(scrollYProgress, [0, 1], [0, 1]);

  useEffect(() => {
    const observers: IntersectionObserver[] = [];

    stepRefs.current.forEach((el, idx) => {
      if (!el) return;
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setActiveStep(idx);
            }
          });
        },
        {
          rootMargin: '-35% 0px -45% 0px',
          threshold: 0.1,
        }
      );
      obs.observe(el);
      observers.push(obs);
    });

    return () => observers.forEach((o) => o.disconnect());
  }, []);

  return (
    <section
      id="como-funciona"
      ref={sectionRef}
      className="relative w-full border-t border-gold/15 bg-noir py-24 sm:py-32 text-ink-light"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Header */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
            {CONTENT.howItWorks.eyebrow}
          </p>
          <h2 className="mt-3 font-serif font-medium text-[38px] sm:text-5xl lg:text-[60px] leading-[1.06] text-ink-light">
            {CONTENT.howItWorks.titleBefore}{' '}
            <span className="font-script font-normal text-[1.18em] text-gold-gradient">
              {CONTENT.howItWorks.titleScript}
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-ink-mutedDark">
            {CONTENT.howItWorks.subtitle()}
          </p>
        </div>

        {/* Two-column Sticky Narrative */}
        <div className="mt-16 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* LEFT: 4 Steps connected by vertical scroll-filled gold line */}
          <div ref={stepsContainerRef} className="relative lg:col-span-7 pl-10 sm:pl-14">
            {/* Base vertical track */}
            <div
              aria-hidden="true"
              className="absolute left-3.5 sm:left-5 top-4 bottom-8 w-[1.5px] bg-gold/15"
            />
            {/* Scroll-filled gold line */}
            <motion.div
              aria-hidden="true"
              style={prefersReducedMotion ? undefined : { scaleY: lineScaleY }}
              className="absolute left-3.5 sm:left-5 top-4 bottom-8 w-[1.5px] origin-top bg-brand-gold shadow-[0_0_12px_rgba(212,185,138,0.65)]"
            />

            <div className="space-y-14 sm:space-y-20">
              {CONTENT.howItWorks.steps.map((step, idx) => {
                const isActive = activeStep === idx;
                return (
                  <div
                    key={step.number}
                    ref={(el) => {
                      stepRefs.current[idx] = el;
                    }}
                    onClick={() => setActiveStep(idx)}
                    className={`relative cursor-pointer rounded-3xl border p-6 sm:p-8 transition-all duration-500 ${
                      isActive
                        ? 'border-gold/50 bg-noir-elevated shadow-[0_18px_50px_rgba(0,0,0,0.5)]'
                        : 'border-gold/10 bg-noir-elevated/35 opacity-60 hover:opacity-90'
                    }`}
                  >
                    {/* Timeline Node Dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[33px] sm:-left-[43px] top-9 h-3.5 w-3.5 rounded-full border transition-all duration-300 ${
                        isActive
                          ? 'scale-125 border-gold-light bg-gold shadow-[0_0_12px_rgba(232,213,168,0.9)]'
                          : 'border-gold/40 bg-noir'
                      }`}
                    />

                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5">
                      <span className="font-serif text-4xl sm:text-5xl font-medium text-gold-gradient">
                        {step.number}
                      </span>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
                          {step.subtitle}
                        </span>
                        <h3 className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-ink-light leading-snug">
                          {step.title}
                        </h3>
                      </div>
                    </div>

                    <p className="mt-4 text-sm sm:text-base leading-[1.7] text-ink-mutedDark">
                      {step.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Sticky Crossfading Abstract Illustration */}
          <div className="lg:col-span-5 lg:sticky lg:top-32">
            <StepAbstractArtwork activeIndex={activeStep} />
          </div>
        </div>
      </div>
    </section>
  );
};
