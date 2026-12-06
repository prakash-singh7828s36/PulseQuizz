import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';

function lazyPage(loadPage, exportName) {
  return lazy(() => loadPage().then((pageModule) => ({ default: pageModule[exportName] })));
}

const LandingPage = lazyPage(() => import('../pages/LandingPage'), 'LandingPage');
const LoginPage = lazyPage(() => import('../pages/LoginPage'), 'LoginPage');
const RegisterPage = lazyPage(() => import('../pages/RegisterPage'), 'RegisterPage');
const JoinEventPage = lazyPage(() => import('../pages/JoinEventPage'), 'JoinEventPage');
const AdminDashboard = lazyPage(() => import('../pages/AdminDashboard'), 'AdminDashboard');
const OrganizerDashboard = lazyPage(
  () => import('../pages/OrganizerDashboard'),
  'OrganizerDashboard',
);
const OrganizerEventDetailsPage = lazyPage(
  () => import('../pages/OrganizerEventDetailsPage'),
  'OrganizerEventDetailsPage',
);
const OrganizerLiveControlPage = lazyPage(
  () => import('../pages/OrganizerLiveControlPage'),
  'OrganizerLiveControlPage',
);
const OrganizerAnalyticsPage = lazyPage(
  () => import('../pages/OrganizerAnalyticsPage'),
  'OrganizerAnalyticsPage',
);
const ParticipantDashboard = lazyPage(
  () => import('../pages/ParticipantDashboard'),
  'ParticipantDashboard',
);
const ParticipantEventPage = lazyPage(
  () => import('../pages/ParticipantEventPage'),
  'ParticipantEventPage',
);

function ScrollToHashAndTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  return null;
}

function NotFoundPage() {
  return (
    <div className="pulse-ambient-canvas min-h-screen flex flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <GlassCard padding="lg" className="max-w-md text-center space-y-4">
          <p className="font-mono text-xs font-semibold text-violet-700">404</p>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Page not found
          </h1>
          <p className="text-sm text-slate-600">
            The route you requested does not exist. Return to the Pulse home page
            or join an event directly.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <GradientButton to="/">Back to Home</GradientButton>
            <GradientButton to="/join" variant="secondary">
              Join Event
            </GradientButton>
          </div>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
}

export function AppRoutes() {
  return (
    <>
      <ScrollToHashAndTop />
      <Suspense
        fallback={
          <div
            className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600"
            role="status"
          >
            Loading Pulse...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/join" element={<JoinEventPage />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/organizer"
            element={
              <ProtectedRoute allowedRoles={['organizer']}>
                <OrganizerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/organizer/events/:id"
            element={
              <ProtectedRoute allowedRoles={['organizer', 'admin']}>
                <OrganizerEventDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/organizer/events/:eventId/live"
            element={
              <ProtectedRoute allowedRoles={['organizer', 'admin']}>
                <OrganizerLiveControlPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/organizer/events/:eventId/analytics"
            element={
              <ProtectedRoute allowedRoles={['organizer', 'admin']}>
                <OrganizerAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/participant"
            element={
              <ProtectedRoute allowedRoles={['participant']}>
                <ParticipantDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/participant/events/:id"
            element={
              <ProtectedRoute allowedRoles={['participant']}>
                <ParticipantEventPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
