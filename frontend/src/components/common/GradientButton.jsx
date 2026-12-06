import { Link } from 'react-router-dom';

const VARIANT_CLASSES = {
  primary:
    'pulse-gradient-bg text-white shadow-sm shadow-indigo-500/25 hover:opacity-95 active:scale-[0.99]',
  secondary:
    'bg-white/90 text-slate-800 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-xs',
  ghost: 'text-slate-700 hover:text-slate-900 hover:bg-slate-100/80',
};

export function GradientButton({
  variant = 'primary',
  children,
  className = '',
  to,
  onClick,
  ...buttonAttrs
}) {
  const baseClasses =
    'inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl font-medium text-sm whitespace-nowrap shrink-0 transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none';

  if (to !== undefined) {
    return (
      <Link
        to={to}
        onClick={onClick}
        className={`${baseClasses} ${VARIANT_CLASSES[variant]} ${className}`}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      onClick={onClick}
      {...buttonAttrs}
      className={`${baseClasses} ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
