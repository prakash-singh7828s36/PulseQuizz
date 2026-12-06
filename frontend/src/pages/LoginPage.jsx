import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { GlassCard } from '../components/common/GlassCard';
import { FormField } from '../components/common/FormField';
import { GradientButton } from '../components/common/GradientButton';
import { extractApiError } from '../api/axios';
import { getDashboardPathByRole, useAuth } from '../context/AuthContext';
import {
  isSafeInternalRedirect,
  validateEmail,
  validatePassword,
} from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function LoginPage() {
  useDocumentTitle('Sign In');

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, isLoading, login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const rawRedirect = searchParams.get('redirect');
  const safeRedirect = isSafeInternalRedirect(rawRedirect) ? rawRedirect : null;

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      if (safeRedirect && user.role === 'participant' && safeRedirect.startsWith('/join')) {
        navigate(safeRedirect, { replace: true });
      } else {
        navigate(getDashboardPathByRole(user.role), { replace: true });
      }
    }
  }, [isLoading, isAuthenticated, user, navigate, safeRedirect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError(null);

    const emailError = validateEmail(email);
    const passwordError = validatePassword(password, 6);

    if (emailError || passwordError) {
      setErrors({ email: emailError, password: passwordError });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const authenticatedUser = await login({
        email: email.trim(),
        password,
      });

      if (authenticatedUser) {
        if (
          safeRedirect &&
          authenticatedUser.role === 'participant' &&
          safeRedirect.startsWith('/join')
        ) {
          navigate(safeRedirect, { replace: true });
        } else {
          navigate(getDashboardPathByRole(authenticatedUser.role), { replace: true });
        }
      }
    } catch (error) {
      setApiError(extractApiError(error, 'Unable to sign in. Please check your credentials.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pulse-ambient-canvas min-h-screen flex flex-col">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Welcome back to Pulse
            </h1>
            <p className="text-sm text-slate-600">
              Sign in to manage live events or view your joined sessions.
            </p>
          </div>

          <GlassCard padding="lg">
            {apiError ? (
              <div
                role="alert"
                className="mb-6 rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-sm text-rose-900"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <p className="font-medium">{apiError}</p>
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <FormField
                id="login-email"
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@organization.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                  if (apiError) setApiError(null);
                }}
                error={errors.email}
                leadingIcon={<Mail className="h-4 w-4" />}
              />

              <FormField
                id="login-password"
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: null }));
                  if (apiError) setApiError(null);
                }}
                error={errors.password}
                leadingIcon={<Lock className="h-4 w-4" />}
                trailingAction={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                }
              />

              <GradientButton
                type="submit"
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </GradientButton>
            </form>

            <div className="mt-6 border-t border-slate-200/70 pt-5 text-center text-sm text-slate-600">
              <span>New to Pulse? </span>
              <Link
                to={safeRedirect ? `/register?redirect=${encodeURIComponent(safeRedirect)}` : '/register'}
                className="font-semibold text-violet-700 hover:text-violet-800 hover:underline"
              >
                Create an account
              </Link>
            </div>
          </GlassCard>
        </div>
      </main>

      <Footer />
    </div>
  );
}
