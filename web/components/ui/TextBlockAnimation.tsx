import React from 'react';

interface TextBlockAnimationProps {
  children: React.ReactNode;
  blockColor?: string;
  animateOnScroll?: boolean;
  delay?: number;
  duration?: number;
  stagger?: number;
  className?: string;
}

export function TextBlockAnimation({ children, className = '' }: TextBlockAnimationProps) {
  return <div className={`page-enter ${className}`}>{children}</div>;
}
