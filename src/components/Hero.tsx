import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, MapPin } from 'lucide-react';
import { CONTENT } from '../content';
import { getHeroBadgeLabel, getPrimaryBookingHref, getPrimaryCtaLabel } from '../config';
import { MagneticButton } from './MagneticButton';
import { StarOrnament } from './StarOrnament';

const PARTICLES = [
  { top: '16%', left: '12%', size: 3, delay: '0s', duration: '7s' },
  { top: '28%', left: '44%', size: 2, delay: '1.4s', duration: '9s' },
  { top: '62%', left: '8%', size: 2.5, delay: '2.2s', duration: '8s' },
  { top: '74%', left: '38%', size: 2, delay: '0.8s', duration: '10s' },
  { top: '22%', left: '88%', size: 3, delay: '1.9s', duration: '8.5s' },
  { top: '54%', left: '92%', size: 2, delay: '3.1s', duration: '7.5s' },
];

export const Hero: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  const portraitY = useTransform(scrollYProgress, [0, 1], ['0%', '13%']);
  const glassCardY = useTransform(scrollYProgress, [0, 1], ['0%', '-22%']);
  const textY = useTransform(scrollYProgress, [0, 1], ['0%', '22%']);
  const darkenOpacity = useTransform(scrollYProgress, [0, 0.9], [0, 0.55]);

  const scrollToAbout = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.getElementById('sobre');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const lineVariants = {
    hidden: { y: '108%', opacity: 0 },
    visible: (i: number) => ({
      y: '0%',
      opacity: 1,
      transition: {
        duration: prefersReducedMotion ? 0.3 : 0.85,
        delay: prefersReducedMotion ? 0 : 0.14 + i * 0.11,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
      },
    }),
  };

  return (
    <section
      id="topo"
      ref={sectionRef}
      className="relative min-h-[100svh] w-full overflow-hidden bg-noir pt-20 lg:pt-24 flex flex-col justify-between"
    >
      {/* Slow moving golden ambient aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[-10%] h-[540px] w-[540px] sm:h-[680px] sm:w-[680px] rounded-full opacity-60 blur-[130px] animate-aura-slow"
        style={{
          background:
            'radial-gradient(circle, rgba(212,185,138,0.28) 0%, rgba(168,139,90,0.10) 48%, rgba(11,10,9,0) 75%)',
        }}
      />

      {/* Giant LJ monogram watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-[-6%] top-[14%] lg:left-[2%] lg:top-[10%] z-0 opacity-[0.035]"
      >
        <img
          src="/assets/logo-monograma.png"
          alt=""
          width={680}
          height={465}
          className="w-[420px] sm:w-[560px] lg:w-[680px] max-w-none object-contain"
        />
      </div>

      {/* Sparse golden dust particles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 hidden sm:block">
        {PARTICLES.map((p, idx) => (
          <span
            key={idx}
            style={{
              top: p.top,
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
            className="absolute rounded-full bg-gold-light/60 shadow-[0_0_8px_rgba(232,213,168,0.8)] animate-star-pulse"
          />
        ))}
      </div>

      {/* MOBILE HERO PORTRAIT (Top layout dissolving into black, text overlapping bottom) */}
      <div className="relative w-full md:hidden flex flex-col items-center pt-2">
        <div className="relative w-full max-w-[360px] h-[390px] flex justify-center overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute top-12 h-64 w-64 rounded-full blur-[70px]"
            style={{
              background:
                'radial-gradient(circle, rgba(212,185,138,0.34) 0%, rgba(11,10,9,0) 72%)',
            }}
          />
          <StarOrnament
            size={16}
            className="absolute top-10 left-8 text-gold-light/85 z-10"
            delayMs={200}
          />
          <StarOrnament
            size={13}
            className="absolute top-24 right-8 text-gold/75 z-10"
            delayMs={1100}
          />
          <img
            src="/assets/laís-retrato-blazer.png"
            alt="Dra. Laís Jokácia usando blazer preto"
            width={630}
            height={1245}
            fetchPriority="high"
            className="relative z-10 h-[430px] w-auto object-contain object-top"
          />
          {/* Bottom dissolve into deep noir */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-36 bg-gradient-to-t from-noir via-noir/90 to-transparent"
          />
        </div>
      </div>

      {/* MAIN GRID (Desktop 12 cols: 7 text / 5 portrait | Tablet 2 cols | Mobile stacked over dissolve) */}
      <div className="relative z-30 mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12 -mt-12 md:mt-0 flex-1 flex items-center">
        <div className="grid w-full grid-cols-1 md:grid-cols-12 items-center gap-8 lg:gap-10">
          {/* LEFT COLUMN: 7 columns */}
          <motion.div
            style={prefersReducedMotion ? undefined : { y: textY }}
            className="md:col-span-7 flex flex-col items-start pb-10 md:py-12 md:pr-4"
          >
            {/* Pulsing status pill */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className="mb-5 inline-flex items-center gap-2.5 rounded-full border border-gold/30 bg-noir-elevated/85 px-4 py-1.5 backdrop-blur-md"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-light opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
              </span>
              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-gold-light">
                {getHeroBadgeLabel()}
              </span>
            </motion.div>

            {/* Eyebrow */}
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08 }}
              className="mb-4 text-[11px] sm:text-xs font-medium uppercase tracking-eyebrow text-gold"
            >
              {CONTENT.brand.eyebrowHero}
            </motion.p>

            {/* Masked line-by-line Headline */}
            <h1 className="font-serif font-medium text-[40px] sm:text-[54px] lg:text-[66px] xl:text-[74px] leading-[1.06] tracking-[-0.01em] text-ink-light">
              <span className="block overflow-hidden pb-1.5">
                <motion.span
                  custom={0}
                  initial="hidden"
                  animate="visible"
                  variants={lineVariants}
                  className="block"
                >
                  {CONTENT.hero.headlineBefore}{' '}
                  <span className="font-script font-normal text-[1.14em] text-gold-gradient pr-2 inline-block">
                    {CONTENT.hero.headlineScript}
                  </span>
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-1">
                <motion.span
                  custom={1}
                  initial="hidden"
                  animate="visible"
                  variants={lineVariants}
                  className="block"
                >
                  investiga a causa e
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-2">
                <motion.span
                  custom={2}
                  initial="hidden"
                  animate="visible"
                  variants={lineVariants}
                  className="block"
                >
                  acompanha de perto.
                </motion.span>
              </span>
            </h1>

            {/* Subheadline */}
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5 max-w-[54ch] text-base sm:text-lg leading-[1.7] text-ink-mutedDark"
            >
              {CONTENT.hero.subheadline}
            </motion.p>

            {/* CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.58, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 flex w-full flex-col xl:flex-row xl:items-center gap-4 xl:gap-6"
            >
              <MagneticButton
                href={getPrimaryBookingHref()}
                external={false}
                size="md"
                className="w-full sm:w-auto"
              >
                <span>{getPrimaryCtaLabel('long')}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </MagneticButton>

              <a
                href="#sobre"
                onClick={scrollToAbout}
                data-cursor="interactive"
                className="group inline-flex min-h-[44px] items-center justify-center sm:justify-start gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-ink-light/90 hover:text-gold-light transition-colors whitespace-nowrap"
              >
                <span className="border-b border-gold/35 pb-0.5 group-hover:border-gold-light transition-colors">
                  {CONTENT.hero.secondaryCta}
                </span>
                <ArrowDownRight className="h-4 w-4 text-gold transition-transform duration-300 group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
              </a>
            </motion.div>

            {/* Mobile glassmorphism location badge */}
            <div className="mt-8 flex md:hidden w-full items-center gap-3 rounded-2xl border border-gold/20 bg-noir-elevated/70 px-4 py-3 backdrop-blur-md">
              <MapPin className="h-4 w-4 text-gold shrink-0" />
              <div>
                <p className="text-xs font-medium tracking-wide text-ink-light">
                  {CONTENT.hero.floatingCardTitle}
                </p>
                <p className="text-[11px] text-ink-mutedDark">
                  {CONTENT.hero.floatingCardSubtitle}
                </p>
              </div>
            </div>
          </motion.div>

          {/* RIGHT COLUMN (Tablet & Desktop): Portrait of Dra. Laís in blazer */}
          <div className="hidden md:flex md:col-span-5 relative items-end justify-center self-end min-h-[540px] lg:min-h-[670px]">
            {/* Warm golden halo behind portrait */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[420px] w-[360px] lg:h-[520px] lg:w-[440px] rounded-full blur-[90px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(212,185,138,0.34) 0%, rgba(168,139,90,0.14) 52%, rgba(11,10,9,0) 76%)',
              }}
            />

            {/* Fine editorial golden arch outline behind */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-10 h-[82%] w-[78%] rounded-t-full border border-gold/20"
            />

            {/* Floating twinkling 4-point stars */}
            <StarOrnament
              size={22}
              className="absolute top-12 left-6 text-gold-light z-20"
              delayMs={150}
            />
            <StarOrnament
              size={15}
              className="absolute top-36 right-4 text-gold z-20"
              delayMs={1400}
            />

            {/* Portrait with parallax */}
            <motion.div
              style={prefersReducedMotion ? undefined : { y: portraitY }}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1.05, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex justify-center w-full"
            >
              <img
                src="/assets/laís-retrato-blazer.png"
                alt="Retrato da Dra. Laís Jokácia de blazer preto"
                width={630}
                height={1245}
                fetchPriority="high"
                className="h-[520px] lg:h-[660px] xl:h-[710px] w-auto object-contain object-bottom select-none"
              />
              {/* Bottom dissolve into deep black */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-noir via-noir/80 to-transparent"
              />
            </motion.div>

            {/* Floating Glassmorphism Card */}
            <motion.div
              style={prefersReducedMotion ? undefined : { y: glassCardY }}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.85, delay: 0.72, ease: [0.22, 1, 0.36, 1] }}
              className="absolute bottom-10 left-0 lg:-left-3 z-30 max-w-[260px] rounded-2xl border border-gold/30 bg-noir-elevated/75 px-5 py-4 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl"
            >
              <div className="flex items-center gap-2 text-gold-light">
                <StarOrnament size={12} pulse={false} />
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em]">
                  {CONTENT.hero.floatingCardTitle}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-mutedDark">
                {CONTENT.hero.floatingCardSubtitle}
              </p>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Scroll indicator at bottom */}
      <div className="relative z-20 hidden sm:flex flex-col items-center pb-5">
        <span className="mb-2 text-[10px] uppercase tracking-[0.28em] text-ink-mutedDark/75">
          {CONTENT.hero.scrollHint}
        </span>
        <div className="relative h-10 w-[1px] bg-gradient-to-b from-gold/55 to-transparent overflow-hidden">
          <span className="absolute top-0 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-gold-light animate-scroll-dot" />
        </div>
      </div>

      {/* Progressive darkening overlay on scroll (strictly behind foreground z-30) */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { opacity: darkenOpacity }}
        className="pointer-events-none absolute inset-0 z-[5] bg-noir"
      />
    </section>
  );
};
