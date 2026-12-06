import { CheckCircle2, Trophy, Users } from 'lucide-react';

export function PollResultsBars({ results, mySelectedOptions = [], showWinner = true }) {
  if (!results || !Array.isArray(results.options)) {
    return null;
  }

  const winningIndexes = new Set(
    (results.winningOptions || []).map((opt) => opt.index),
  );
  const selectedSet = new Set(mySelectedOptions);

  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {results.options.map((option) => {
          const isWinner = showWinner && results.totalVotes > 0 && winningIndexes.has(option.index);
          const isMyChoice = selectedSet.has(option.index);

          return (
            <div
              key={option.index}
              className={`rounded-xl border p-3 transition-colors ${
                isWinner
                  ? 'border-violet-300 bg-violet-50/55'
                  : 'border-slate-200/80 bg-white/80'
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-medium text-slate-900 truncate">
                    {option.text}
                  </span>
                  {isMyChoice ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Your vote</span>
                    </span>
                  ) : null}
                  {isWinner ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-violet-700 font-semibold">
                      <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{results.isTie ? 'Tied Lead' : 'Leading'}</span>
                    </span>
                  ) : null}
                </div>

                <div className="shrink-0 font-mono tabular-nums text-slate-700">
                  <span className="font-semibold text-slate-900">
                    {option.percentage}%
                  </span>{' '}
                  <span className="text-slate-500">
                    ({option.votes})
                  </span>
                </div>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isWinner
                      ? 'pulse-gradient-bg'
                      : 'bg-slate-400/75'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, option.percentage))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
          <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span>{results.participationCount || 0} participants voted</span>
        </span>
        {showWinner && results.winningOption ? (
          <span className="text-slate-700">
            <span className="font-medium">
              {results.isTie ? 'Leading tie:' : 'Top choice:'}
            </span>{' '}
            <span className="font-semibold text-violet-700">
              {results.isTie
                ? results.winningOptions.map((o) => o.text).join(', ')
                : results.winningOption.text}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
