import React from 'react';
import { ArrowRight } from 'lucide-react';

interface FlowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text: string;
  variant?: 'primary' | 'secondary';
  icon?: React.ReactNode;
}

export function FlowButton({ text, variant = 'primary', icon, className = '', type = 'button', ...rest }: FlowButtonProps) {
  return (
    <button
      type={type}
      className={`flow-btn ${variant === 'primary' ? 'flow-btn-primary' : ''} ${className}`}
      {...rest}
    >
      <span className="flow-bg" aria-hidden="true" />
      <span className="flow-content">
        {icon}
        <span>{text}</span>
        <ArrowRight className="flow-arrow h-4 w-4" aria-hidden="true" />
      </span>
    </button>
  );
}
