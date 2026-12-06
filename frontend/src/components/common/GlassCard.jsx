const PADDING_MAP = {
  none: '',
  sm: 'p-4 sm:p-5',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function GlassCard({ children, className = '', padding = 'md' }) {
  return (
    <div
      className={`pulse-surface-glass rounded-2xl transition-colors duration-200 ${PADDING_MAP[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
