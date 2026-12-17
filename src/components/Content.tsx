import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Instagram, ArrowUpRight } from 'lucide-react';
import { CONTENT } from '../content';
import { SITE_CONFIG } from '../config';
import { MagneticButton } from './MagneticButton';

export const Content: React.FC = () => {
  const posts = CONTENT.educationalContent.posts;
  const [activeIndex, setActiveIndex] = useState(1);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef<number | null>(null);

  const goPrev = () => setActiveIndex((prev) => (prev > 0 ? prev - 1 : posts.length - 1));
  const goNext = () => setActiveIndex((prev) => (prev < posts.length - 1 ? prev + 1 : 0));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const delta = e.clientX - dragStartX.current;
    if (delta > 48) goPrev();
    if (delta < -48) goNext();
    dragStartX.current = null;
  };

  return (
    <section
      id="conteudo"
      className="relative w-full overflow-hidden bg-gradient-to-b from-cream via-[#F3E6DC] to-cream py-20 sm:py-28 lg:py-32 text-ink-dark"
    >
      {/* Rosé ambient orb */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 h-[420px] w-[720px] rounded-full bg-rose-soft/65 blur-[120px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Header + Navigation Controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold-deep">
              {CONTENT.educationalContent.eyebrow}
            </p>
            <h2 className="mt-3 font-serif font-medium text-[40px] sm:text-5xl lg:text-[62px] leading-[1.06] text-ink-dark">
              {CONTENT.educationalContent.titleBefore}{' '}
              <span className="font-script font-normal text-[1.18em] text-gold-deep">
                {CONTENT.educationalContent.titleScript}
              </span>
            </h2>
            <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-ink-mutedLight">
              {CONTENT.educationalContent.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-end">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Arte anterior"
              data-cursor="interactive"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-gold-deep/35 bg-cream/85 text-ink-dark transition-all hover:border-gold-deep hover:bg-gold/15"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Próxima arte"
              data-cursor="interactive"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-gold-deep/35 bg-cream/85 text-ink-dark transition-all hover:border-gold-deep hover:bg-gold/15"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Center-Focus Drag & Snap Stage */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="relative mt-12 select-none cursor-grab active:cursor-grabbing touch-pan-y"
        >
          <div className="flex items-center justify-center min-h-[540px] sm:min-h-[620px] relative">
            {posts.map((post, idx) => {
              let offset = idx - activeIndex;
              if (offset > posts.length / 2) offset -= posts.length;
              if (offset < -posts.length / 2) offset += posts.length;

              const isCenter = offset === 0;
              const isNeighbor = Math.abs(offset) === 1;
              const isFar = Math.abs(offset) > 1;

              return (
                <motion.article
                  key={post.id}
                  onClick={() => setActiveIndex(idx)}
                  animate={{
                    x: `${offset * 86}%`,
                    scale: isCenter ? 1 : isNeighbor ? 0.86 : 0.72,
                    opacity: isCenter ? 1 : isNeighbor ? 0.58 : 0,
                    zIndex: isCenter ? 30 : isNeighbor ? 20 : 10,
                    filter: isCenter ? 'blur(0px)' : 'blur(1.5px)',
                  }}
                  whileHover={isCenter ? { scale: 1.03 } : undefined}
                  transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                  style={{ pointerEvents: isFar ? 'none' : 'auto' }}
                  className="absolute w-[285px] sm:w-[350px] lg:w-[380px] rounded-[28px] border border-gold-deep/25 bg-white/90 p-3.5 shadow-editorial-light transition-shadow duration-300 hover:shadow-2xl"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[20px] bg-noir/5">
                    <img
                      src={post.image}
                      alt={post.alt}
                      width={640}
                      height={800}
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="px-2 pt-4 pb-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-gold-deep">
                      {post.category}
                    </span>
                    <h3 className="mt-1 font-serif text-2xl font-medium text-ink-dark leading-tight">
                      {post.title}
                    </h3>
                    <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-ink-mutedLight">
                      {post.subtitle}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Pagination Dots */}
          <div className="mt-6 flex items-center justify-center gap-2">
            {posts.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Selecionar conteúdo: ${p.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === activeIndex ? 'w-8 bg-gold-deep' : 'w-2 bg-gold-deep/25'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Ghost Gold Button to Instagram + Ethical Note */}
        <div className="mt-12 flex flex-col items-center text-center gap-4">
          <MagneticButton
            href={SITE_CONFIG.INSTAGRAM_URL}
            variant="ghost-dark"
            size="md"
          >
            <Instagram className="h-4 w-4 text-gold-deep" />
            <span>{CONTENT.educationalContent.instagramCta}</span>
            <ArrowUpRight className="h-4 w-4 text-gold-deep" />
          </MagneticButton>

          <p className="text-xs tracking-wide text-ink-mutedLight/85">
            {CONTENT.educationalContent.disclaimer}
          </p>
        </div>
      </div>
    </section>
  );
};
