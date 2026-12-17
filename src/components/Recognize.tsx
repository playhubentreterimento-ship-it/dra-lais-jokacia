import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { CONTENT } from '../content';
import { getPrimaryCtaLabel, getWhatsAppUrl } from '../config';
import { MagneticButton } from './MagneticButton';
import { StarOrnament } from './StarOrnament';

const RecognizePhrase: React.FC<{ phrase: string }> = ({ phrase }) => {
  const ref = useRef<HTMLParagraphElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 85%', 'end 15%'],
  });

  // Lights up to 100% opacity in the center of the viewport, 25% outside
  const opacity = useTransform(scrollYProgress, [0, 0.38, 0.5, 0.62, 1], [0.25, 0.95, 1, 0.95, 0.25]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [0.97, 1.02, 0.97]);

  return (
    <motion.p
      ref={ref}
      style={prefersReducedMotion ? undefined : { opacity, scale }}
      className="mx-auto max-w-4xl py-8 sm:py-11 text-center font-serif italic text-[30px] sm:text-[44px] lg:text-[54px] leading-[1.18] text-ink-light transition-colors"
    >
      {phrase}
    </motion.p>
  );
};

export const Recognize: React.FC = () => {
  return (
    <section className="relative w-full overflow-hidden bg-noir py-24 sm:py-36 text-ink-light">
      {/* Soft center warm light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[520px] w-[520px] rounded-full bg-gold/10 blur-[140px]"
      />

      <div className="relative z-10 mx-auto max-w-5xl px-5 sm:px-8">
        <div className="flex flex-col items-center text-center mb-10 sm:mb-14">
          <StarOrnament size={18} className="text-gold mb-4" />
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
            {CONTENT.recognize.eyebrow}
          </p>
        </div>

        <div className="divide-y divide-gold/10">
          {CONTENT.recognize.phrases.map((phrase) => (
            <RecognizePhrase key={phrase} phrase={phrase} />
          ))}
        </div>

        {/* Ethical Closing Statement + CTA */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          className="mt-16 sm:mt-20 flex flex-col items-center text-center"
        >
          <div className="h-12 w-[1px] bg-gradient-to-b from-transparent via-gold to-transparent mb-7" />
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-medium text-gold-gradient">
            {CONTENT.recognize.closingTitle}
          </h2>
          <p className="mt-4 max-w-[52ch] text-base leading-[1.7] text-ink-mutedDark">
            {CONTENT.recognize.closingSubtitle}
          </p>
          <div className="mt-9 w-full sm:w-auto">
            <MagneticButton
              href={getWhatsAppUrl()}
              size="lg"
              className="w-full sm:w-auto"
            >
              <span>{getPrimaryCtaLabel('long')}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </MagneticButton>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
