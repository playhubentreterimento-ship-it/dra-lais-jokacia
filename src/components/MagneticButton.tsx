import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface MagneticButtonProps {
  children: React.ReactNode;
  href?: string;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  variant?: 'gold' | 'ghost-gold' | 'ghost-dark';
  size?: 'md' | 'lg' | 'sm';
  className?: string;
  external?: boolean;
  type?: 'button' | 'submit';
  ariaLabel?: string;
  strength?: number;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  href,
  onClick,
  variant = 'gold',
  size = 'md',
  className = '',
  external = true,
  type = 'button',
  ariaLabel,
  strength = 0.22,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !ref.current || window.innerWidth < 1024) return;
    const rect = ref.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    setOffset({
      x: (e.clientX - centerX) * strength,
      y: (e.clientY - centerY) * strength,
    });
  };

  const handleMouseLeave = () => {
    setOffset({ x: 0, y: 0 });
  };

  const sizeClasses = {
    sm: 'min-h-[42px] px-5 py-2.5 text-[12px]',
    md: 'min-h-[52px] px-7 py-3.5 text-[13px]',
    lg: 'min-h-[58px] px-9 py-4 text-[13.5px] sm:text-[14px]',
  }[size];

  const variantClasses = {
    gold:
      'bg-gold-shimmer text-noir shadow-gold-glow hover:shadow-gold-glow-strong border border-gold-light/40',
    'ghost-gold':
      'bg-transparent text-gold border border-gold/45 hover:border-gold-light hover:bg-gold/10',
    'ghost-dark':
      'bg-transparent text-ink-dark border border-gold-deep/45 hover:border-gold-deep hover:bg-gold/15',
  }[variant];

  const sharedClasses = `group relative inline-flex items-center justify-center gap-2.5 rounded-full font-sans font-semibold uppercase tracking-cta overflow-hidden select-none transition-all duration-300 active:scale-[0.98] ${sizeClasses} ${variantClasses} ${className}`;

  const inner = (
    <>
      {variant === 'gold' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2.5 text-center leading-snug">
        {children}
      </span>
    </>
  );

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      animate={{ x: offset.x, y: offset.y }}
      transition={{ type: 'spring', stiffness: 240, damping: 18, mass: 0.45 }}
      className={`inline-block ${className.includes('w-full') ? 'w-full' : ''}`}
    >
      {href ? (
        <a
          href={href}
          onClick={onClick}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
          aria-label={ariaLabel}
          data-cursor="interactive"
          className={sharedClasses}
        >
          {inner}
        </a>
      ) : (
        <button
          type={type}
          onClick={onClick}
          aria-label={ariaLabel}
          data-cursor="interactive"
          className={sharedClasses}
        >
          {inner}
        </button>
      )}
    </motion.div>
  );
};
