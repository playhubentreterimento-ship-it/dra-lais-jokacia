import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { getPrimaryCtaLabel, getWhatsAppUrl } from '../config';

export const WhatsAppFloat: React.FC = () => {
  const [pastHero, setPastHero] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  useEffect(() => {
    const checkViewport = () => setIsMobile(window.innerWidth < 768);
    const onScroll = () => {
      setPastHero(window.scrollY > window.innerHeight * 0.65);
    };
    checkViewport();
    onScroll();
    window.addEventListener('resize', checkViewport, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const show = isMobile || pastHero;
  const label = getPrimaryCtaLabel('short');

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, scale: 0.82, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.82, y: 16 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-50 flex items-center gap-3"
          onMouseEnter={() => setTooltipOpen(true)}
          onMouseLeave={() => setTooltipOpen(false)}
        >
          <AnimatePresence>
            {tooltipOpen && !isMobile && (
              <motion.span
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-none rounded-full border border-gold/30 bg-noir-elevated/95 px-4 py-2 text-xs font-medium tracking-wide text-ink-light shadow-xl backdrop-blur-md"
              >
                {label} · WhatsApp
              </motion.span>
            )}
          </AnimatePresence>

          <a
            href={getWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label} pelo WhatsApp`}
            data-cursor="interactive"
            className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-gold-shimmer text-noir shadow-gold-glow transition-transform duration-300 hover:scale-105 focus-visible:scale-105"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-gold-light/60 animate-ping opacity-25"
            />
            <MessageCircle className="h-6 w-6 stroke-[1.9]" />
          </a>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
