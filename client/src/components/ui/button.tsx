import { ReactNode, ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'default' | 'outline' | 'ghost';

export const Button = ({
  children,
  className = '',
  variant = 'default',
  type = 'button',
  ...props
}: { children: ReactNode; className?: string; variant?: ButtonVariant } & ButtonHTMLAttributes<HTMLButtonElement>) => {
  // Mindestens 48 px hoch, damit der Daumen sicher trifft.
  const base =
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed';

  const variants: Record<ButtonVariant, string> = {
    default: 'bg-indigo-700 text-white enabled:hover:bg-indigo-800 enabled:active:bg-indigo-900 disabled:bg-indigo-100 disabled:text-indigo-900',
    outline: 'border border-indigo-300 bg-white text-indigo-800 enabled:hover:bg-indigo-50 enabled:active:bg-indigo-100 disabled:opacity-60',
    ghost: 'text-indigo-800 enabled:hover:bg-indigo-100 enabled:active:bg-indigo-200 disabled:opacity-60',
  };

  return (
    <button type={type} className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
};
