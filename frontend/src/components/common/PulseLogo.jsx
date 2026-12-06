import { Link } from 'react-router-dom';

export function PulseLogo({ to = '/', size = 'md' }) {
  const iconSize = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2"
    >
      <span
        className={`${iconSize} pulse-gradient-bg inline-flex items-center justify-center rounded-xl text-white shadow-sm shadow-indigo-500/25`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-4 w-4"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12h3.5l2.5-6 4 12 2.8-6H21" />
        </svg>
      </span>
      <span
        className={`${textSize} font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0`}
      >
        Pulse
      </span>
    </Link>
  );
}
