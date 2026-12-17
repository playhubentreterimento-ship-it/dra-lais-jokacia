import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { StarOrnament } from './StarOrnament';

interface SectionDividerProps {
  from: 'dark' | 'cream' | 'rose';
  to: 'dark' | 'cream' | 'rose';
}

const COLOR_MAP = {
  dark: '#0B0A09',
  cream: '#F6EFE6',
  rose: '#E9CFC6',
};

export const SectionDivider: React.FC<SectionDividerProps> = ({ from, to }) => {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 92%', 'end 38%'],
  });

  const pathLength = useTransform(scrollYProgress, [0, 1], [0.05, 1]);
  const starOpacity = useTransform(scrollYProgress, [0.25, 0.75], [0.25, 1]);

  const isLightContext = from !== 'dark' && to !== 'dark';
  const strokeColor = isLightContext ? '#A88B5A' : '#D4B98A';

  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        background: `linear-gradient(180deg, ${COLOR_MAP[from]} 0%, ${COLOR_MAP[to]} 100%)`,
      }}
      className="relative w-full h-24 sm:h-32 flex items-center justify-center overflow-hidden select-none"
    >
      <div className="relative w-full max-w-5xl px-6 flex items-center justify-center">
        <svg
          className="w-full h-6 overflow-visible"
          viewBox="0 0 1000 24"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={`gold-line-${from}-${to}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0" />
              <stop offset="28%" stopColor={strokeColor} stopOpacity="0.55" />
              <stop offset="50%" stopColor="#E8D5A8" stopOpacity="0.95" />
              <stop offset="72%" stopColor={strokeColor} stopOpacity="0.55" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          <motion.path
            d="M 20 12 L 472 12"
            stroke={`url(#gold-line-${from}-${to})`}
            strokeWidth="1.2"
            style={prefersReducedMotion ? undefined : { pathLength }}
          />
          <motion.path
            d="M 980 12 L 528 12"
            stroke={`url(#gold-line-${from}-${to})`}
            strokeWidth="1.2"
            style={prefersReducedMotion ? undefined : { pathLength }}
          />
        </svg>

        <motion.div
          style={prefersReducedMotion ? undefined : { opacity: starOpacity }}
          className="absolute flex items-center justify-center"
        >
          <StarOrnament
            size={15}
            color={isLightContext ? '#A88B5A' : '#D4B98A'}
            pulse
          />
        </motion.div>
      </div>
    </div>
  );
};
