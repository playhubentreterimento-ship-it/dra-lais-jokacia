import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Video, MapPin, CheckCircle2, CalendarClock, ShieldCheck, Mic, PhoneOff } from 'lucide-react';
import { CONTENT } from '../content';
import { StarOrnament } from './StarOrnament';

export const OnlineConsult: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'online' | 'presencial'>('online');
  const prefersReducedMotion = useReducedMotion();

  const currentTab =
    CONTENT.onlineConsult.tabs.find((t) => t.id === activeTab) ||
    CONTENT.onlineConsult.tabs[0];

  return (
    <section className="relative w-full overflow-hidden border-t border-gold/15 bg-[#0F0D0B] py-24 sm:py-32 text-ink-light">
      {/* Subtle golden glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[-12%] top-1/4 h-[480px] w-[480px] rounded-full bg-gold/8 blur-[130px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-16 items-center">
          {/* LEFT 7 COLUMNS: Objection handling + Animated Tabs + Follow-up block */}
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
              {CONTENT.onlineConsult.eyebrow}
            </p>
            <h2 className="mt-3 font-serif font-medium text-[38px] sm:text-5xl lg:text-[58px] leading-[1.06] text-ink-light">
              {CONTENT.onlineConsult.titleBefore}{' '}
              <span className="font-script font-normal text-[1.18em] text-gold-gradient">
                {CONTENT.onlineConsult.titleScript}
              </span>
            </h2>

            <p className="mt-4 max-w-[60ch] text-base leading-[1.7] text-ink-mutedDark">
              {CONTENT.onlineConsult.intro}
            </p>

            {/* Animated Pill Tabs */}
            <div
              role="tablist"
              aria-label="Modalidades de consulta"
              className="mt-8 inline-flex rounded-full border border-gold/25 bg-noir p-1.5"
            >
              {CONTENT.onlineConsult.tabs.map((tab) => {
                const isSelected = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.id)}
                    data-cursor="interactive"
                    className={`relative flex items-center gap-1.5 sm:gap-2 rounded-full px-4 sm:px-7 py-2.5 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.13em] sm:tracking-[0.16em] whitespace-nowrap transition-all duration-200 ${
                      isSelected
                        ? 'bg-brand-gold text-noir shadow-gold-glow'
                        : 'text-ink-mutedDark hover:text-ink-light'
                    }`}
                  >
                    <span className="relative z-10 flex items-center gap-1.5 sm:gap-2">
                      {tab.id === 'online' ? (
                        <Video className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Sliding Tab Content */}
            <div className="mt-7 min-h-[290px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentTab.id}
                  initial={{ opacity: 0, x: prefersReducedMotion ? 0 : 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: prefersReducedMotion ? 0 : -18 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-3xl border border-gold/20 bg-noir-elevated/90 p-6 sm:p-8"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
                    {currentTab.eyebrow}
                  </span>
                  <h3 className="mt-2 font-serif text-2xl sm:text-3xl font-medium text-ink-light">
                    {currentTab.title}
                  </h3>
                  <p className="mt-3 text-sm sm:text-[15px] leading-[1.7] text-ink-mutedDark">
                    {currentTab.description}
                  </p>

                  <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentTab.whenMakesSense.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 rounded-xl border border-gold/10 bg-noir/50 p-3 text-xs sm:text-[13px] leading-snug text-ink-light/90"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-5 border-t border-gold/15 pt-4 text-xs sm:text-[13px] italic text-gold-light/90">
                    {currentTab.complementNote}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Dedicated Follow-Up ("Acompanhamento") Block */}
            <div className="mt-6 rounded-2xl border border-gold/25 bg-gradient-to-r from-noir-elevated via-[#191613] to-noir-elevated p-5 sm:p-6">
              <div className="flex items-center gap-2.5 text-gold-light">
                <CalendarClock className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.2em]">
                  {CONTENT.onlineConsult.followUpBox.title}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-gold/15 bg-noir/55 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">
                    {CONTENT.onlineConsult.followUpBox.presencialLabel}
                  </p>
                  <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-ink-light/90">
                    {CONTENT.onlineConsult.followUpBox.presencialText}
                  </p>
                </div>
                <div className="rounded-xl border border-gold/15 bg-noir/55 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">
                    {CONTENT.onlineConsult.followUpBox.onlineLabel}
                  </p>
                  <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-ink-light/90">
                    {CONTENT.onlineConsult.followUpBox.onlineText}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 5 COLUMNS: Floating 3D Perspective Smartphone Video-Call Mockup */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      y: [-7, 7, -7],
                      rotateY: [-7, -3, -7],
                      rotateX: [3, 1, 3],
                    }
              }
              transition={{
                duration: 7.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{ transformPerspective: 1200 }}
              className="relative w-full max-w-[320px] sm:max-w-[340px]"
            >
              {/* Halo behind phone */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-8 rounded-full bg-gold/15 blur-[65px]"
              />

              {/* Phone Bezel */}
              <div className="relative overflow-hidden rounded-[44px] border-[2px] border-gold/45 bg-noir p-3 shadow-[0_35px_90px_rgba(0,0,0,0.85)]">
                {/* Screen */}
                <div className="relative overflow-hidden rounded-[34px] bg-[#141210] aspect-[9/17] flex flex-col justify-between p-4">
                  {/* Top Bar */}
                  <div className="relative z-20 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-noir/80 border border-gold/30 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-gold-light backdrop-blur-md">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Teleconsulta Segura
                    </span>
                    <StarOrnament size={13} className="text-gold-light" />
                  </div>

                  {/* Stylized Interface Center: Doctor PiP + Clinical Notes Wave (No patient face) */}
                  <div className="relative z-10 my-auto flex flex-col items-center">
                    {/* Small circular/rounded photo of Dra. Laís */}
                    <div className="relative h-32 w-32 overflow-hidden rounded-full border-2 border-gold shadow-gold-glow bg-noir">
                      <img
                        src="/assets/lais-jaleco.jpg"
                        alt="Dra. Laís Jokácia em atendimento por videochamada"
                        width={260}
                        height={260}
                        loading="lazy"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>

                    <p className="mt-3.5 font-serif text-xl text-ink-light">
                      Dra. Laís Jokácia
                    </p>
                    <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold">
                      Médica · Clínica Geral
                    </p>

                    {/* Stylized Voice/Listening Waveform */}
                    <div
                      aria-hidden="true"
                      className="mt-5 flex items-center justify-center gap-1.5 h-7"
                    >
                      {[40, 75, 100, 60, 90, 50, 80, 45].map((h, i) => (
                        <span
                          key={i}
                          style={{ height: `${h}%` }}
                          className="w-1 rounded-full bg-gradient-to-t from-gold-deep to-gold-light opacity-85"
                        />
                      ))}
                    </div>

                    {/* Clinical checklist card inside screen */}
                    <div className="mt-5 w-full rounded-2xl border border-gold/20 bg-noir/85 p-3.5 backdrop-blur-md">
                      <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold-light">
                        <ShieldCheck className="h-3.5 w-3.5 text-gold" />
                        <span>Escuta & Conduta</span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mutedDark">
                        Anamnese detalhada · Pedidos de exames e prescrição digital quando necessários.
                      </p>
                    </div>
                  </div>

                  {/* Bottom Stylized Call Controls */}
                  <div className="relative z-20 flex items-center justify-center gap-4 pt-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/25 bg-noir-elevated text-ink-light/80">
                      <Mic className="h-4 w-4" />
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/25 bg-noir-elevated text-ink-light/80">
                      <Video className="h-4 w-4" />
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold/20 border border-gold/40 text-gold-light">
                      <PhoneOff className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};
