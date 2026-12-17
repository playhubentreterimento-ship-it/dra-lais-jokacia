import React from 'react';
import { CONTENT } from '../content';
import { StarOrnament } from './StarOrnament';

export const Marquee: React.FC = () => {
  const items = CONTENT.marquee;

  const renderGroup = (groupKey: string) => (
    <div
      key={groupKey}
      className="flex shrink-0 items-center gap-8 sm:gap-12 pr-8 sm:pr-12"
      aria-hidden={groupKey !== 'g1'}
    >
      {items.map((item) => (
        <React.Fragment key={`${groupKey}-${item}`}>
          <span className="font-serif italic text-2xl sm:text-3xl lg:text-[34px] font-normal tracking-wide text-gold/90 whitespace-nowrap">
            {item}
          </span>
          <StarOrnament size={14} pulse={false} className="text-gold-deep" />
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <section
      aria-label="Frentes de cuidado"
      className="marquee-wrapper relative w-full overflow-hidden border-y border-gold/15 bg-noir py-6 sm:py-8"
    >
      {/* Left and right fade masks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 sm:w-32 bg-gradient-to-r from-noir to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 sm:w-32 bg-gradient-to-l from-noir to-transparent"
      />

      <div className="marquee-track">
        {renderGroup('g1')}
        {renderGroup('g2')}
        {renderGroup('g3')}
      </div>
    </section>
  );
};
