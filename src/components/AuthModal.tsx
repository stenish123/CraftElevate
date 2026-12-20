import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, Loader2, Mail, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { BrandLogo } from './BrandLogo';

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthModalProps {
  onClose: () => void;
  onSuccess?: () => void;
}

function getFriendlyAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in was canceled before finishing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in pop-up. Please allow pop-ups and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a password with at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet. In the Firebase Console, open Authentication → Sign-in method and enable Email/Password.';
    default:
      return err instanceof Error ? err.message : 'Unable to complete authentication right now.';
  }
}

export function AuthModal({ onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setNotice('Password reset link sent. Please check your inbox and spam folder.');
        return;
      }

      if (mode === 'signup') {
        if (password.length < 6) {
          setError('Please choose a password with at least 6 characters.');
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        const trimmedName = displayName.trim().slice(0, 120);
        if (trimmedName) {
          await updateProfile(cred.user, { displayName: trimmedName });
        }
        await sendEmailVerification(cred.user);
        setNeedsVerification(true);
        setNotice(
          'Account created! We sent a verification link to your email. Click it to enable cloud saves and storefront publishing.'
        );
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      if (!cred.user.emailVerified) {
        setNeedsVerification(true);
        setNotice(
          'Signed in! Please verify your email address to enable cloud saves and storefront publishing.'
        );
        return;
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setError(null);
    setLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setNotice('Verification email sent again. Check your inbox and spam folder.');
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!auth.currentUser) return;
    setError(null);
    setLoading(true);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        onSuccess?.();
        onClose();
      } else {
        setNotice('Still waiting for email verification. Open the link we sent to your inbox, then click this button again.');
      }
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in or sign up to CraftElevate"
    >
      <div className="bg-white border border-[#DCE2EA] rounded-2xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <BrandLogo size="sm" />
            <h2 className="text-xl font-semibold text-[#111827] pt-1">
              {needsVerification
                ? 'Verify your email'
                : mode === 'signup'
                  ? 'Create your account'
                  : mode === 'reset'
                    ? 'Reset your password'
                    : 'Sign in to CraftElevate'}
            </h2>
            <p className="text-xs text-[#4B5563] leading-relaxed">
              {needsVerification
                ? 'Verify your email address so your account can securely save drafts, publish listings, and send inquiries.'
                : 'Save your catalog drafts, publish products to the live storefront, and manage wholesale buyer inquiries across devices.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#EEF1F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 leading-relaxed">
            {error}
          </p>
        )}

        {notice && (
          <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 leading-relaxed flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {needsVerification ? (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleCheckVerified()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              I have verified my email
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleResendVerification()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[40px] text-xs font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#F8F9FA] disabled:opacity-50 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              Resend verification email
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827] cursor-pointer"
            >
              Continue browsing for now
            </button>
          </div>
        ) : (
          <>
            {mode !== 'reset' && (
              <div className="grid grid-cols-2 p-1 bg-[#EEF1F5] rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`py-2 rounded-md transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white text-[#1E3A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 rounded-md transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-[#1E3A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === 'signup' && (
                <label className="block space-y-1 text-xs font-medium text-[#374151]">
                  Full Name
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Meena Devi"
                    autoComplete="name"
                    className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg bg-white text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                  />
                </label>
              )}

              <label className="block space-y-1 text-xs font-medium text-[#374151]">
                Email Address
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full px-3 py-2.5 text-sm border border-[#DCE2EA] rounded-lg bg-white text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                />
              </label>

              {mode !== 'reset' && (
                <label className="block space-y-1 text-xs font-medium text-[#374151]">
                  <span className="flex items-center justify-between">
                    <span>Password</span>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </span>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full ps-3 pe-10 py-2.5 text-sm border border-[#DCE2EA] rounded-lg bg-white text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 end-0 px-3 flex items-center text-[#64748B] hover:text-[#111827] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] text-sm font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {mode === 'signup'
                  ? 'Create Account'
                  : mode === 'reset'
                    ? 'Send Reset Link'
                    : 'Sign In with Email'}
              </button>
            </form>

            {mode === 'reset' ? (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="w-full py-1.5 text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
              >
                Back to Sign In
              </button>
            ) : (
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-[#DCE2EA]" />
                  <span className="px-3 text-[11px] font-medium text-[#64748B]">or</span>
                  <div className="flex-1 border-t border-[#DCE2EA]" />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 min-h-[44px] text-sm font-semibold bg-white border border-[#DCE2EA] text-[#111827] rounded-lg hover:bg-[#F8F9FA] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.92.62-2.1.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10 10 0 0 0 12 22Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M6.26 13.73a5.98 5.98 0 0 1 0-3.46V7.63H2.85a10 10 0 0 0 0 8.74l3.41-2.64Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.98 14.76 2 12 2a10 10 0 0 0-9.15 5.63l3.41 2.64c.81-2.42 3.07-4.22 5.74-4.22Z"
                    />
                  </svg>
                  Continue with Google
                </button>
              </>
            )}

            <p className="text-[11px] text-[#64748B] text-center">
              You can still browse the storefront and draft locally without signing in.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
