import { Link } from 'react-router-dom';
import { PulseLogo } from '../common/PulseLogo';

export function Footer() {
  return (
    <footer className="border-t border-slate-200/80 bg-white/70 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <PulseLogo size="sm" />
            <p className="max-w-sm text-sm leading-relaxed text-slate-600">
              Live audience engagement for conferences, workshops, classrooms, and
              team town halls. Polls, quizzes, Q&amp;A, and voting in one focused
              workspace.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Platform</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/#features" className="hover:text-slate-900 transition-colors">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" className="hover:text-slate-900 transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/join" className="hover:text-slate-900 transition-colors">
                  Join Event
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Workspaces</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/organizer" className="hover:text-slate-900 transition-colors">
                  Organizer Dashboard
                </Link>
              </li>
              <li>
                <Link to="/participant" className="hover:text-slate-900 transition-colors">
                  Participant Dashboard
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-slate-900 transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-slate-900 transition-colors">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-slate-200/70 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} Pulse Audience Engagement Platform.</p>
          <p>Frontend interface preview · Illustrative metrics shown across demo views.</p>
        </div>
      </div>
    </footer>
  );
}
