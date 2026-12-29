import { InputHTMLAttributes } from 'react';

// text-base (16 px) verhindert, dass iPhones beim Antippen hineinzoomen.
export const Input = ({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input
    className={`min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-300 placeholder:text-slate-500 disabled:bg-slate-100 ${className}`}
    {...props}
  />
);
