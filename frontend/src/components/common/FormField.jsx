import { AlertCircle } from 'lucide-react';

export function FormField({
  id,
  label,
  error,
  hint,
  leadingIcon,
  trailingAction,
  className = '',
  ...inputProps
}) {
  const hasError = Boolean(error);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-slate-800"
      >
        {label}
      </label>

      <div className="relative">
        {leadingIcon ? (
          <span
            className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"
            aria-hidden="true"
          >
            {leadingIcon}
          </span>
        ) : null}

        <input
          id={id}
          aria-invalid={hasError}
          aria-describedby={hasError ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`w-full min-h-[44px] rounded-xl bg-white/90 text-sm text-slate-900 placeholder:text-slate-400 border transition-colors duration-150 focus:outline-none focus:ring-2 ${
            leadingIcon ? 'pl-10' : 'pl-3.5'
          } ${trailingAction ? 'pr-11' : 'pr-3.5'} ${
            hasError
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-200 hover:border-slate-300 focus:border-violet-500 focus:ring-violet-500/20'
          } ${className}`}
          {...inputProps}
        />

        {trailingAction ? (
          <div className="absolute inset-y-0 right-2 flex items-center">
            {trailingAction}
          </div>
        ) : null}
      </div>

      {hasError ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-rose-600"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
