import React from 'react';

interface StarOrnamentProps {
  className?: string;
  size?: number;
  pulse?: boolean;
  delayMs?: number;
  color?: string;
}

export const StarOrnament: React.FC<StarOrnamentProps> = ({
  className = '',
  size = 18,
  pulse = true,
  delayMs = 0,
  color = 'currentColor',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`inline-block shrink-0 ${pulse ? 'animate-star-pulse' : ''} ${className}`}
    >
      <path
        d="M12 0.8C12.35 7.45 16.55 11.65 23.2 12C16.55 12.35 12.35 16.55 12 23.2C11.65 16.55 7.45 12.35 0.8 12C7.45 11.65 11.65 7.45 12 0.8Z"
        fill={color}
      />
    </svg>
  );
};
