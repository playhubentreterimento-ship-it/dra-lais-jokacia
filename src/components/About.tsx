import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import {
  HeartHandshake,
  Stethoscope,
  GraduationCap,
  Baby,
  Compass,
} from 'lucide-react';
import { CONTENT, TimelineItem } from '../content';
import { StarOrnament } from './StarOrnament';

const ICON_MAP: Record<TimelineItem['icon'], React.FC<{ className?: string }>> = {
  'heart-handshake': HeartHandshake,
  stethoscope: Stethoscope,
  'graduation-cap': GraduationCap,
  baby: Baby,
  compass: Compass,
};

export const About: React.FC = () => {
  const timelineRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress: timelineProgress } = useScroll({
    target: timelineRef,
    offset: ['start 80%', 'end 55%'],
  });

  const { scrollYProgress: photoProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const lineScaleY = useTransform(timelineProgress, [0, 1], [0, 1]);
  const photoY = useTransform(photoProgress, [0, 1], ['-3%', '4%']);

  return (
    <section
      id="sobre"
      ref={sectionRef}
      className="relative w-full overflow-hidden bg-cream py-20 sm:py-28 lg:py-36 text-ink-dark"
    >
      {/* Subtle rosé ambient glow in upper right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[-8%] h-[460px] w-[460px] rounded-full bg-rose-soft/55 blur-[110px]"
      />

      {/* Subtle LJ monogram watermark on cream */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -bottom-16 -left-16 opacity-[0.045]"
      >
        <img
          src="/assets/logo-lj-light.png"
          alt=""
          width={480}
          height={430}
          loading="lazy"
          className="w-[380px] lg:w-[480px] object-contain"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-16 items-start">
          {/* LEFT 5 COLUMNS: Arched frame portrait with displaced gold outline */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 flex flex-col items-center lg:items-start">
            <div className="relative w-full max-w-[400px] sm:max-w-[430px]">
              {/* Displaced golden arch frame behind */}
              <div
                aria-hidden="true"
                className="absolute -right-3.5 -bottom-3.5 sm:-right-5 sm:-bottom-5 h-full w-full rounded-t-[220px] rounded-b-[28px] border border-gold-deep/55 bg-rose-soft/25"
              />

              {/* Twinkling star accents */}
              <StarOrnament
                size={18}
                color="#A88B5A"
                className="absolute -top-3 -left-3 z-20"
              />

              {/* Photo container */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 overflow-hidden rounded-t-[220px] rounded-b-[28px] border border-gold-deep/25 bg-noir shadow-editorial-light aspect-[4/5]"
              >
                <motion.img
                  style={prefersReducedMotion ? undefined : { y: photoY }}
                  src="/assets/lais-jaleco.jpg"
                  alt="Dra. Laís Jokácia de jaleco preto bordado e estetoscópio dourado"
                  width={952}
                  height={1653}
                  loading="lazy"
                  className="h-[108%] w-full object-cover object-top"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-noir/55 to-transparent"
                />
              </motion.div>

              {/* Editorial caption pill ("2 formações · 1 propósito") */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.65, delay: 0.25 }}
                className="relative z-20 -mt-6 ml-4 sm:ml-6 inline-flex items-center gap-3 rounded-full border border-gold-deep/35 bg-cream/95 px-5 py-2.5 shadow-lg backdrop-blur-md"
              >
                <StarOrnament size={12} color="#A88B5A" pulse={false} />
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-ink-dark">
                  {CONTENT.about.badgeNumeric}
                </span>
              </motion.div>
            </div>
          </div>

          {/* RIGHT 7 COLUMNS: Narrative + Vertical Gold-Drawn Timeline */}
          <div className="lg:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.6 }}
              className="text-xs font-semibold uppercase tracking-eyebrow text-gold-deep"
            >
              {CONTENT.about.eyebrow}
            </motion.p>

            <motion.h2
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.75, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 font-serif font-medium text-[42px] sm:text-[56px] lg:text-[66px] leading-[1.05] tracking-[-0.01em] text-ink-dark"
            >
              {CONTENT.about.titleBefore}{' '}
              <span className="font-script font-normal text-[1.18em] text-gold-deep">
                {CONTENT.about.titleScript}
              </span>
            </motion.h2>

            {/* Key texts */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.75, delay: 0.16 }}
              className="mt-6 space-y-4 max-w-[60ch]"
            >
              <p className="font-serif text-2xl sm:text-[28px] leading-[1.35] text-ink-dark">
                {CONTENT.about.lead}
              </p>
              <p className="text-base sm:text-[17px] leading-[1.75] text-ink-mutedLight">
                {CONTENT.about.narrative}
              </p>
              <blockquote className="border-l-2 border-gold-deep/60 pl-5 py-1 font-serif italic text-xl sm:text-2xl text-ink-dark/90">
                “{CONTENT.about.philosophy}”
              </blockquote>
            </motion.div>

            {/* Vertical Timeline with Scroll-Drawn Gold Line */}
            <div ref={timelineRef} className="relative mt-12 sm:mt-14 pl-8 sm:pl-11">
              {/* Background static track */}
              <div
                aria-hidden="true"
                className="absolute left-[15px] sm:left-[19px] top-3 bottom-4 w-[1.5px] bg-gold-deep/20"
              />
              {/* Animated gold progress line */}
              <motion.div
                aria-hidden="true"
                style={prefersReducedMotion ? undefined : { scaleY: lineScaleY }}
                className="absolute left-[15px] sm:left-[19px] top-3 bottom-4 w-[1.5px] origin-top bg-gradient-to-b from-gold-deep via-gold to-gold-deep"
              />

              <div className="space-y-8 sm:space-y-9">
                {CONTENT.about.timeline.map((item, idx) => {
                  const IconComponent = ICON_MAP[item.icon];
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 22 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: '-50px' }}
                      transition={{
                        duration: 0.65,
                        delay: idx * 0.07,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="relative group"
                    >
                      {/* Icon Node */}
                      <div className="absolute -left-8 sm:-left-11 top-0.5 flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-gold-deep/45 bg-cream text-gold-deep shadow-sm transition-colors duration-300 group-hover:bg-gold-deep group-hover:text-cream">
                        <IconComponent className="h-4 w-4 stroke-[1.6]" />
                      </div>

                      <div className="rounded-2xl border border-gold-deep/15 bg-white/55 p-5 sm:p-6 backdrop-blur-sm transition-all duration-300 hover:border-gold-deep/40 hover:bg-white/80">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-deep">
                          {item.label}
                        </span>
                        <h3 className="mt-1 font-serif text-2xl font-medium text-ink-dark">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-sm sm:text-[15px] leading-relaxed text-ink-mutedLight">
                          {item.description}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
