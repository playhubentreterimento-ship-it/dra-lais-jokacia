import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Sparkles, Check, Pill, Activity } from 'lucide-react';
import { CONTENT, ServiceCardItem } from '../content';
import { getWhatsAppUrl } from '../config';
import { StarOrnament } from './StarOrnament';

const BIOMARKERS = [
  { code: 'FERRITINA', desc: 'Reservas de ferro' },
  { code: 'VITAMINA D', desc: 'Saúde óssea e imune' },
  { code: 'TSH · T4L', desc: 'Eixo da tireoide' },
  { code: 'VITAMINA B12', desc: 'Foco e disposição' },
];

const PARCHMENT_ROWS = [
  { med: 'Metformina', nut: 'Vitamina B12' },
  { med: 'Omeprazol / Pantoprazol', nut: 'Magnésio · Ferro · B12' },
  { med: 'Anticoncepcionais', nut: 'Complexo B · Magnésio · Zinco' },
  { med: 'Estatinas', nut: 'Coenzima Q10' },
];

interface ServiceCardProps {
  item: ServiceCardItem;
}

const ServiceVisual: React.FC<{ item: ServiceCardItem }> = ({ item }) => {
  if (item.visualType === 'nutrition') {
    return (
      <div className="relative h-52 sm:h-56 w-full overflow-hidden rounded-2xl border border-gold/20 bg-noir">
        <div className="grid grid-cols-12 h-full gap-1.5">
          <div className="col-span-7 h-full overflow-hidden">
            <img
              src={item.image}
              alt="Frutas frescas e alimentos ricos em fibras e nutrientes"
              width={600}
              height={750}
              loading="lazy"
              className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
            />
          </div>
          <div className="col-span-5 h-full overflow-hidden">
            <img
              src={item.imageSecondary}
              alt="Refeições organizadas para rotina saudável"
              width={600}
              height={750}
              loading="lazy"
              className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
            />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-noir via-noir/25 to-transparent" />
        <span className="absolute bottom-3 left-3.5 rounded-full border border-gold/35 bg-noir/85 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-gold-light backdrop-blur-md">
          Nutrição real & rotina
        </span>
      </div>
    );
  }

  if (item.visualType === 'hormonal') {
    return (
      <div className="relative h-52 sm:h-56 w-full overflow-hidden rounded-2xl border border-gold/25 bg-[#120F0C] p-5 flex flex-col justify-between">
        {/* Golden eclipse light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full blur-[45px]"
          style={{
            background:
              'radial-gradient(circle, rgba(232,213,168,0.42) 0%, rgba(201,169,110,0.12) 58%, transparent 78%)',
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 320 140"
          className="w-full h-28 overflow-visible opacity-90"
          fill="none"
        >
          <defs>
            <linearGradient id="hormoneWave" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#A88B5A" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#E8D5A8" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#C9A96E" stopOpacity="0.3" />
            </linearGradient>
          </defs>
          <circle cx="160" cy="70" r="46" stroke="#D4B98A" strokeOpacity="0.25" strokeWidth="1" />
          <circle cx="160" cy="70" r="30" stroke="#E8D5A8" strokeOpacity="0.45" strokeWidth="1" />
          <path
            d="M 10 82 C 65 28, 115 112, 160 70 C 205 28, 255 110, 310 56"
            stroke="url(#hormoneWave)"
            strokeWidth="1.8"
          />
          <circle cx="160" cy="70" r="4.5" fill="#E8D5A8" />
        </svg>

        <div className="relative z-10 flex items-center justify-between border-t border-gold/15 pt-3">
          <div className="flex items-center gap-2 text-gold-light">
            <Sparkles className="h-3.5 w-3.5" />
            <span className="text-[10.5px] uppercase tracking-[0.2em]">
              Sono · Energia · Menopausa
            </span>
          </div>
          <StarOrnament size={13} className="text-gold" />
        </div>
      </div>
    );
  }

  if (item.visualType === 'biomarkers') {
    return (
      <div className="relative h-52 sm:h-56 w-full overflow-hidden rounded-2xl border border-gold/25 bg-[#100E0C] p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-gold/15 pb-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
            Painel Investigativo
          </span>
          <Activity className="h-3.5 w-3.5 text-gold/75" />
        </div>

        <div className="grid grid-cols-1 gap-1.5 my-auto py-1">
          {BIOMARKERS.slice(0, 4).map((b, i) => (
            <div
              key={b.code}
              className="flex items-baseline justify-between rounded-lg border border-gold/10 bg-noir-elevated/75 px-3 py-1.5"
            >
              <div className="flex items-baseline gap-2.5">
                <span className="font-serif italic text-xs text-gold/75">0{i + 1}</span>
                <span className="font-sans text-[11px] font-semibold tracking-[0.14em] text-ink-light">
                  {b.code}
                </span>
              </div>
              <span className="text-[11px] text-ink-mutedDark truncate max-w-[165px]">
                {b.desc}
              </span>
            </div>
          ))}
        </div>

        <p className="text-[10px] tracking-[0.14em] uppercase text-ink-mutedDark/75">
          Leitura integrada à história clínica
        </p>
      </div>
    );
  }

  // Parchment visual (inspired by "Medicamentos que roubam seus nutrientes")
  return (
    <div className="relative h-52 sm:h-56 w-full overflow-hidden rounded-2xl border border-gold-deep/45 bg-gradient-to-br from-[#F3E5CE] via-[#EAD5B3] to-[#DFC398] p-4 text-ink-dark shadow-inner flex flex-col justify-between">
      <div className="flex items-center justify-between border-b border-ink-dark/15 pb-2">
        <span className="font-serif italic font-semibold text-sm text-ink-dark">
          Uso contínuo → Nutrientes em atenção
        </span>
        <Pill className="h-3.5 w-3.5 text-gold-deep" />
      </div>

      <div className="space-y-1.5 my-auto">
        {PARCHMENT_ROWS.map((row) => (
          <div
            key={row.med}
            className="flex items-center justify-between gap-2 rounded-lg bg-white/55 px-2.5 py-1.5 text-[11px]"
          >
            <span className="font-semibold text-ink-dark truncate">{row.med}</span>
            <span className="text-gold-deep font-bold">→</span>
            <span className="text-ink-mutedLight font-medium truncate text-right">{row.nut}</span>
          </div>
        ))}
      </div>

      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-dark/70">
        Revisão criteriosa e individualizada
      </span>
    </div>
  );
};

const ServiceCard: React.FC<ServiceCardProps> = ({ item }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !cardRef.current || window.innerWidth < 1024) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rotateX: -y * 5,
      rotateY: x * 6,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0 });
  };

  return (
    <motion.article
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transformPerspective: 1100,
      }}
      animate={{
        rotateX: tilt.rotateX,
        rotateY: tilt.rotateY,
      }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className="group relative flex h-full w-[86vw] sm:w-[400px] lg:w-[440px] shrink-0 snap-center flex-col justify-between rounded-[28px] border border-gold/20 bg-noir-elevated/95 p-6 sm:p-8 transition-colors duration-500 hover:border-gold-light/70 hover:shadow-[0_24px_70px_-20px_rgba(212,185,138,0.28)]"
    >
      {/* Top Row: Number & Tag */}
      <div>
        <div className="flex items-center justify-between">
          <span className="font-serif text-3xl text-gold/80">{item.number}</span>
          <span className="rounded-full border border-gold/25 bg-noir/70 px-3.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.18em] text-gold-light">
            {item.tag}
          </span>
        </div>

        {/* Dedicated Art Direction Visual */}
        <div className="mt-5">
          <ServiceVisual item={item} />
        </div>

        {/* Title & Editorial Quote */}
        <h3 className="mt-6 font-serif text-3xl sm:text-[34px] font-medium leading-[1.12] text-ink-light">
          {item.title}
        </h3>

        <p className="mt-2.5 font-serif italic text-lg text-gold-light/95">
          {item.quote}
        </p>

        <p className="mt-3 text-sm leading-relaxed text-ink-mutedDark">
          {item.description}
        </p>

        {/* Clean bullet points */}
        <ul className="mt-4 space-y-2 border-t border-gold/15 pt-4">
          {item.highlights.map((hl) => (
            <li key={hl} className="flex items-start gap-2.5 text-xs sm:text-[13px] text-ink-light/85">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
              <span>{hl}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Bottom CTA ("Saiba mais" glowing reveal on hover, always accessible) */}
      <div className="mt-6 pt-3 border-t border-gold/10 flex items-center justify-between">
        <a
          href={getWhatsAppUrl({ assunto: item.whatsappTopic })}
          target="_blank"
          rel="noopener noreferrer"
          data-cursor="interactive"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-gold-light transition-all duration-300 lg:opacity-75 lg:group-hover:opacity-100"
        >
          <span>Saiba mais pelo WhatsApp</span>
          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
        <StarOrnament size={12} pulse={false} className="text-gold/50 group-hover:text-gold-light transition-colors" />
      </div>
    </motion.article>
  );
};

export const Services: React.FC = () => {
  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const mobileCarouselRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [activeMobileDot, setActiveMobileDot] = useState(0);

  const { scrollYProgress } = useScroll({
    target: desktopContainerRef,
    offset: ['start start', 'end end'],
  });

  // Translate 4 cards (4 * 440px + 3 * 28px = 1844px) horizontally cleanly within viewport
  const xTranslate = useTransform(scrollYProgress, [0, 1], ['0%', '-52%']);

  const handleMobileScroll = () => {
    const el = mobileCarouselRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;
    const ratio = el.scrollLeft / maxScroll;
    const index = Math.round(ratio * (CONTENT.services.items.length - 1));
    setActiveMobileDot(Math.min(CONTENT.services.items.length - 1, Math.max(0, index)));
  };

  return (
    <section id="atendimento" className="relative w-full bg-noir text-ink-light">
      {/* DESKTOP STICKY HORIZONTAL SCROLL */}
      <div
        ref={desktopContainerRef}
        className={`hidden lg:block relative ${prefersReducedMotion ? 'py-28' : 'h-[270vh]'}`}
      >
        <div
          className={`${
            prefersReducedMotion
              ? 'relative'
              : 'sticky top-0 flex min-h-screen flex-col justify-center overflow-hidden pt-20 pb-6'
          }`}
        >
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[540px] w-[780px] rounded-full bg-gold/5 blur-[140px]"
          />

          <div className="mx-auto w-full max-w-7xl px-12 mb-8 flex items-end justify-between gap-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
                {CONTENT.services.eyebrow}
              </p>
              <h2 className="mt-2 font-serif font-medium text-5xl xl:text-[60px] leading-[1.06] text-ink-light">
                {CONTENT.services.titleBefore}{' '}
                <span className="font-script font-normal text-[1.18em] text-gold-gradient">
                  {CONTENT.services.titleScript}
                </span>
              </h2>
            </div>
            <p className="max-w-[40ch] text-sm leading-relaxed text-ink-mutedDark">
              {CONTENT.services.subtitle}
            </p>
          </div>

          {/* Horizontal Cards Track */}
          <div className="w-full pl-[max(3rem,calc((100vw-80rem)/2+3rem))] pr-16">
            <motion.div
              style={prefersReducedMotion ? undefined : { x: xTranslate }}
              className={`flex gap-7 ${prefersReducedMotion ? 'flex-wrap' : 'w-max'}`}
            >
              {CONTENT.services.items.map((item) => (
                <ServiceCard key={item.id} item={item} />
              ))}
            </motion.div>
          </div>

          {/* Fine Gold Progress Bar underneath */}
          {!prefersReducedMotion && (
            <div className="mx-auto mt-8 w-full max-w-7xl px-12 flex items-center gap-4">
              <span className="font-serif italic text-sm text-gold">01</span>
              <div className="relative h-[1.5px] flex-1 bg-gold/15 overflow-hidden">
                <motion.div
                  style={{ scaleX: scrollYProgress }}
                  className="h-full w-full origin-left bg-brand-gold"
                />
              </div>
              <span className="font-serif italic text-sm text-gold">04</span>
            </div>
          )}
        </div>
      </div>

      {/* MOBILE & TABLET SWIPE SNAP CAROUSEL */}
      <div className="lg:hidden py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
            {CONTENT.services.eyebrow}
          </p>
          <h2 className="mt-3 font-serif font-medium text-[38px] sm:text-5xl leading-[1.08] text-ink-light">
            {CONTENT.services.titleBefore}{' '}
            <span className="font-script font-normal text-[1.18em] text-gold-gradient">
              {CONTENT.services.titleScript}
            </span>
          </h2>
          <p className="mt-3 max-w-[52ch] text-sm sm:text-base leading-relaxed text-ink-mutedDark">
            {CONTENT.services.subtitle}
          </p>
        </div>

        <div
          ref={mobileCarouselRef}
          onScroll={handleMobileScroll}
          className="mt-10 flex gap-5 overflow-x-auto snap-x snap-mandatory px-5 sm:px-8 pb-6 no-scrollbar"
        >
          {CONTENT.services.items.map((item) => (
            <ServiceCard key={item.id} item={item} />
          ))}
        </div>

        {/* Dot Indicators */}
        <div className="mt-3 flex items-center justify-center gap-2.5" role="tablist" aria-label="Indicadores de frentes de cuidado">
          {CONTENT.services.items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Ver card ${idx + 1}: ${item.title}`}
              onClick={() => {
                const el = mobileCarouselRef.current;
                if (!el) return;
                const cardWidth = el.scrollWidth / CONTENT.services.items.length;
                el.scrollTo({ left: cardWidth * idx, behavior: 'smooth' });
              }}
              className={`h-2 rounded-full transition-all duration-300 ${
                activeMobileDot === idx ? 'w-8 bg-gold' : 'w-2 bg-gold/25'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
