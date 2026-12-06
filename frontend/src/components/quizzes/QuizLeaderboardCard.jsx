import { Medal, Trophy } from 'lucide-react';

export function QuizLeaderboardCard({ leaderboard = [], title = 'Live Leaderboard' }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-violet-600" aria-hidden="true" />
          <h4 className="font-display text-sm font-semibold text-slate-900">
            {title}
          </h4>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500">
          {leaderboard.length} {leaderboard.length === 1 ? 'player' : 'players'}
        </span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="p-5 text-center text-xs text-slate-500">
          Scores will appear here as participants answer questions.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-slate-500">
                <th className="px-4 py-2.5 font-medium">Rank</th>
                <th className="px-3 py-2.5 font-medium">Participant</th>
                <th className="px-3 py-2.5 font-medium text-right">Correct</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {leaderboard.map((row) => (
                <tr
                  key={`${row.rank}-${row.participantName}`}
                  className={row.rank === 1 ? 'bg-violet-50/55' : 'hover:bg-slate-50/80'}
                >
                  <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-slate-900">
                    <span className="inline-flex items-center gap-1">
                      {row.rank <= 3 ? (
                        <Medal
                          className={`h-3.5 w-3.5 ${
                            row.rank === 1
                              ? 'text-amber-500'
                              : row.rank === 2
                                ? 'text-slate-400'
                                : 'text-amber-700'
                          }`}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span>#{row.rank}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">
                    {row.participantName}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {row.correctAnswers}/{row.totalQuestions}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {row.completionStatus}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-violet-700">
                    {row.totalScore} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
