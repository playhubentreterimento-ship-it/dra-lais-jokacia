import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus } from 'lucide-react';
import { CONTENT } from '../content';
import { isPreLancamento } from '../config';

export const FAQ: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const pre = isPreLancamento();

  return (
    <section
      id="faq"
      className="relative w-full border-t border-gold/15 bg-[#0E0C0A] py-24 sm:py-32 text-ink-light"
    >
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-gold">
            {CONTENT.faq.eyebrow}
          </p>
          <h2 className="mt-3 font-serif font-medium text-[38px] sm:text-5xl lg:text-[58px] leading-[1.06] text-ink-light">
            {CONTENT.faq.titleBefore}{' '}
            <span className="font-script font-normal text-[1.18em] text-gold-gradient">
              {CONTENT.faq.titleScript}
            </span>
          </h2>
          <p className="mx-auto mt-3 max-w-[50ch] text-base text-ink-mutedDark">
            {CONTENT.faq.subtitle}
          </p>
        </div>

        <div className="mt-14 border-t border-gold/20">
          {CONTENT.faq.items.map((item, idx) => {
            const isOpen = openIndex === idx;
            const answer = pre ? item.answerPre : item.answerActive;

            return (
              <div key={item.question} className="border-b border-gold/20">
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  data-cursor="interactive"
                  className="group flex w-full items-center justify-between gap-6 py-6 text-left transition-colors"
                >
                  <span
                    className={`font-serif text-2xl sm:text-[28px] font-medium leading-snug transition-colors ${
                      isOpen ? 'text-gold-light' : 'text-ink-light group-hover:text-gold'
                    }`}
                  >
                    {item.question}
                  </span>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                      isOpen
                        ? 'rotate-45 border-gold bg-gold/15 text-gold-light'
                        : 'border-gold/30 text-gold group-hover:border-gold'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="pb-7 pr-8 text-base leading-[1.75] text-ink-mutedDark max-w-[66ch]">
                        {answer}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
