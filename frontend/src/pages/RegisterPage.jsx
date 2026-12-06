import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Presentation,
  User,
  Users,
} from 'lucide-react';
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
  validateFullName,
  validatePassword,
} from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function RegisterPage() {
  useDocumentTitle('Create Account');

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, isLoading, register } = useAuth();

  const rawRedirect = searchParams.get('redirect');
  const safeRedirect = isSafeInternalRedirect(rawRedirect) ? rawRedirect : null;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState(
    safeRedirect?.startsWith('/join') ? 'participant' : 'organizer',
  );
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    const fullNameError = validateFullName(fullName);
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password, 8);
    const confirmError =
      !confirmPassword
        ? 'Please confirm your password.'
        : confirmPassword !== password
          ? 'Passwords do not match.'
          : null;

    if (fullNameError || emailError || passwordError || confirmError) {
      setErrors({
        fullName: fullNameError,
        email: emailError,
        password: passwordError,
        confirmPassword: confirmError,
      });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const createdUser = await register({
        name: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });

      if (createdUser) {
        if (
          safeRedirect &&
          createdUser.role === 'participant' &&
          safeRedirect.startsWith('/join')
        ) {
          navigate(safeRedirect, { replace: true });
        } else {
          navigate(getDashboardPathByRole(createdUser.role), { replace: true });
        }
      }
    } catch (error) {
      setApiError(extractApiError(error, 'Unable to create your account. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pulse-ambient-canvas min-h-screen flex flex-col">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-lg space-y-6">
          <div className="text-center space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Create your Pulse account
            </h1>
            <p className="text-sm text-slate-600">
              Choose whether you are hosting sessions or joining live events.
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
                id="register-name"
                label="Full name"
                type="text"
                autoComplete="name"
                placeholder="Jordan Taylor"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: null }));
                  if (apiError) setApiError(null);
                }}
                error={errors.fullName}
                leadingIcon={<User className="h-4 w-4" />}
              />

              <FormField
                id="register-email"
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="jordan@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                  if (apiError) setApiError(null);
                }}
                error={errors.email}
                leadingIcon={<Mail className="h-4 w-4" />}
              />

              <fieldset className="space-y-2">
                <legend className="block text-sm font-medium text-slate-800">
                  Select your primary role
                </legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRole('organizer')}
                    aria-pressed={role === 'organizer'}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${
                      role === 'organizer'
                        ? 'border-violet-500 bg-gradient-to-br from-indigo-50/80 via-violet-50/70 to-pink-50/60'
                        : 'border-slate-200 bg-white/80 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        role === 'organizer'
                          ? 'pulse-gradient-bg text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Presentation className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">
                        Organizer
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-600">
                        Host events and manage audiences
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('participant')}
                    aria-pressed={role === 'participant'}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${
                      role === 'participant'
                        ? 'border-violet-500 bg-gradient-to-br from-indigo-50/80 via-violet-50/70 to-pink-50/60'
                        : 'border-slate-200 bg-white/80 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        role === 'participant'
                          ? 'pulse-gradient-bg text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">
                        Participant
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-600">
                        Join rooms using codes or QR
                      </span>
                    </span>
                  </button>
                </div>
              </fieldset>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  id="register-password"
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Min. 8 characters"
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

                <FormField
                  id="register-confirm-password"
                  label="Confirm password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (errors.confirmPassword)
                      setErrors((prev) => ({ ...prev, confirmPassword: null }));
                    if (apiError) setApiError(null);
                  }}
                  error={errors.confirmPassword}
                  leadingIcon={<Lock className="h-4 w-4" />}
                />
              </div>

              <GradientButton
                type="submit"
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <span>Create Account</span>
                )}
              </GradientButton>
            </form>

            <div className="mt-6 border-t border-slate-200/70 pt-5 text-center text-sm text-slate-600">
              <span>Already have an account? </span>
              <Link
                to={safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login'}
                className="font-semibold text-violet-700 hover:text-violet-800 hover:underline"
              >
                Sign in
              </Link>
            </div>
          </GlassCard>
        </div>
      </main>

      <Footer />
    </div>
  );
}
