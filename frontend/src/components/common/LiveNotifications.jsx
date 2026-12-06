import { BarChart3, Bell, CheckCircle2, HelpCircle, MessageSquare, Radio, X } from 'lucide-react';

function resolveIcon(type) {
  switch (type) {
    case 'poll':
      return <BarChart3 className="h-4 w-4 text-violet-600" aria-hidden="true" />;
    case 'quiz':
      return <HelpCircle className="h-4 w-4 text-indigo-600" aria-hidden="true" />;
    case 'qa':
      return <MessageSquare className="h-4 w-4 text-fuchsia-600" aria-hidden="true" />;
    case 'event_ended':
      return <CheckCircle2 className="h-4 w-4 text-slate-600" aria-hidden="true" />;
    case 'event':
      return <Radio className="h-4 w-4 text-emerald-600" aria-hidden="true" />;
    default:
      return <Bell className="h-4 w-4 text-violet-600" aria-hidden="true" />;
  }
}

export function LiveNotifications({ notifications = [], onDismiss }) {
  if (!notifications.length) return null;

  return (
    <section
      aria-label="Live event notifications"
      aria-live="polite"
      className="space-y-2"
    >
      {notifications.map((item) => (
        <div
          key={item.id}
          className="flex items-start justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-md transition-all"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="mt-0.5 shrink-0">{resolveIcon(item.type)}</span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">{item.title}</p>
              {item.message ? (
                <p className="mt-0.5 text-xs text-slate-600 break-words">{item.message}</p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismiss?.(item.id)}
            aria-label={`Dismiss notification: ${item.title}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </section>
  );
}
