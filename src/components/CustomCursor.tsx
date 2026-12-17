import React, { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion';

export const CustomCursor: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);

  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);

  const springX = useSpring(cursorX, { stiffness: 460, damping: 34, mass: 0.3 });
  const springY = useSpring(cursorY, { stiffness: 460, damping: 34, mass: 0.3 });

  useEffect(() => {
    if (prefersReducedMotion) return;
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    const check = () => setEnabled(media.matches && window.innerWidth >= 1024);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (!enabled) return;

    const onMove = (e: MouseEvent) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
      if (!visible) setVisible(true);

      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(
        target?.closest('a, button, summary, input, textarea, [data-cursor="interactive"]')
      );
      setHovered(isInteractive);
    };

    const onLeave = () => setVisible(false);

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [enabled, cursorX, cursorY, visible]);

  if (!enabled) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x: springX,
        y: springY,
        translateX: '-50%',
        translateY: '-50%',
      }}
      animate={{
        opacity: visible ? 1 : 0,
        scale: hovered ? 2.6 : 1,
      }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`pointer-events-none fixed top-0 left-0 z-[90] rounded-full transition-colors duration-200 ${
        hovered
          ? 'h-4 w-4 border border-gold-light/80 bg-gold/20 backdrop-blur-[1px]'
          : 'h-2.5 w-2.5 bg-gold shadow-[0_0_12px_rgba(212,185,138,0.85)]'
      }`}
    />
  );
};
