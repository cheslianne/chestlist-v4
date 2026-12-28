import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ENABLED_OAUTH_PROVIDERS } from '../lib/authProviders';
import type { ColorMode, ThemeName } from '@chestlist/domain/types';
import { ChestIcon } from '../components/Navbar';
import { Icon3D } from '../components/ui/Icon3D';
import { STITCH_THEMES } from '../lib/themes';
import { PRIMARY_SPACES } from '../layout/navigation';
import { SPACE_ICON_3D } from '../layout/VerticalSidebar';
import * as api from '../api';
import {
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  Lock,
  X,
  Mail,
  CheckCircle2,
  Sparkles,
  Sun,
  Moon,
  ArrowLeft,
} from 'lucide-react';

interface LoginViewProps {
  currentTheme: ThemeName;
  onThemeChange?: (theme: ThemeName) => void;
  colorMode?: ColorMode;
  onToggleColorMode?: () => void;
  onSuccess: (theme: ThemeName) => void;
  /** Missing when new accounts are closed. */
  onGoToSignUp?: () => void;
  /** She came from an emailed link that no longer works. */
  linkExpired?: boolean;
  onBackToLanding: () => void;
  showToast: (msg: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  currentTheme,
  onThemeChange,
  colorMode = 'light',
  onToggleColorMode,
  onSuccess,
  onGoToSignUp,
  onBackToLanding,
  linkExpired = false,
  showToast,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(
    linkExpired ? 'That email link has expired. Press "Forgot password?" to get a new one.' : null
  );
  const [retryAction, setRetryAction] = useState<(() => Promise<void>) | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Lockout countdown timer
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  // Forgot password modal state
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [isSendingReset, setIsSendingReset] = useState(false);

  useEffect(() => {
    const checkLockout = () => {
      const remaining = api.getLoginLockoutRemaining();
      setLockoutSeconds(remaining);
    };
    checkLockout();
    const interval = setInterval(checkLockout, 1000);
    return () => clearInterval(interval);
  }, []);

  const performLogin = async () => {
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both email and password.');
      triggerShake();
      return;
    }

    setErrorMessage(null);
    setRetryAction(null);
    setIsSubmitting(true);

    try {
      const user = await api.logIn({
        email: email.trim(),
        password,
        keepSignedIn,
      });
      showToast(`Welcome back, ${user.name}!`);
      onSuccess(user.theme);
    } catch (err: unknown) {
      if (!(err instanceof api.UserSafeError)) {
        console.error('[Chestlist][LoginView][logIn]', err);
      }
      const safeMsg = api.getUserSafeErrorMessage(err);
      setErrorMessage(safeMsg);
      if (safeMsg === api.GENERIC_USER_ERROR) {
        setRetryAction(() => performLogin);
      }
      triggerShake();
      const remaining = api.getLoginLockoutRemaining();
      if (remaining > 0) {
        setLockoutSeconds(remaining);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin();
  };

  const handleDemoLogin = async () => {
    setErrorMessage(null);
    setRetryAction(null);
    setIsSubmitting(true);
    try {
      const user = await api.logInDemoUser();
      showToast(`Welcome, ${user.name}! Sample budget & notes loaded.`);
      onSuccess(user.theme);
    } catch (err: unknown) {
      if (!(err instanceof api.UserSafeError)) {
        console.error('[Chestlist][LoginView][demoLogin]', err);
      }
      setErrorMessage(api.getUserSafeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const triggerShake = () => {
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 300);
  };

  const handleSocialSignIn = async (provider: 'google' | 'apple') => {
    try {
      setErrorMessage(null);
      setRetryAction(null);
      setIsSubmitting(true);
      await api.signInWithOAuth(provider);
    } catch (err: unknown) {
      if (!(err instanceof api.UserSafeError)) {
        console.error('[Chestlist][LoginView][OAuth]', err);
      }
      const safeMsg = api.getUserSafeErrorMessage(err);
      setErrorMessage(safeMsg);
      if (safeMsg === api.GENERIC_USER_ERROR) {
        setRetryAction(() => () => handleSocialSignIn(provider));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const performSendResetLink = async () => {
    if (!forgotEmail.trim()) return;
    setForgotError(null);
    setIsSendingReset(true);
    try {
      await api.sendPasswordReset(forgotEmail.trim());
      setForgotSubmitted(true);
      setTimeout(() => {
        setIsForgotModalOpen(false);
        setForgotSubmitted(false);
        setForgotEmail('');
        showToast('Password reset instructions sent to your email.');
      }, 1800);
    } catch (err: unknown) {
      if (!(err instanceof api.UserSafeError)) {
        console.error('[Chestlist][LoginView][sendPasswordReset]', err);
      }
      setForgotError(api.getUserSafeErrorMessage(err));
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSendResetLink = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSendResetLink();
  };

  const isLocked = lockoutSeconds > 0;

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 text-[var(--c-tertiary)]">
      {/* Slim Top Utility Bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold text-[var(--c-muted)] hover:text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Chestlist</span>
        </button>

        <div className="flex items-center gap-2">
          {onThemeChange && (
            <div
              className="flex items-center gap-1 p-1 rounded-full bg-[var(--c-card)] border border-[var(--c-border-strong)]"
              role="group"
              aria-label="Choose theme"
            >
              {STITCH_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onThemeChange(t.id)}
                  aria-label={`Switch to ${t.label}`}
                  aria-pressed={currentTheme === t.id}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    currentTheme === t.id
                      ? 'ring-2 ring-offset-1 ring-offset-[var(--c-card)] ring-[var(--c-tertiary)] scale-110'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: t.primary }}
                />
              ))}
            </div>
          )}

          {onToggleColorMode && (
            <button
              type="button"
              onClick={onToggleColorMode}
              aria-pressed={colorMode === 'dark'}
              aria-label={
                colorMode === 'dark' ? 'Switch to Warm Light Mode' : 'Switch to Warm Dark Mode'
              }
              className="w-9 h-9 rounded-full bg-[var(--c-card)] border border-[var(--c-border-strong)] flex items-center justify-center text-[var(--c-primary-ink)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
            >
              {colorMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Split Editorial Auth Stage */}
      <div className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
        {/* Left Editorial Brand Showcase (Desktop) */}
        <motion.aside
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="hidden lg:flex lg:col-span-6 chest-v4-card chest-v4-dot-surface p-8 flex-col justify-between gap-8 min-h-[500px]"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[16px] bg-[var(--c-primary-soft)] border border-[var(--c-border-strong)] text-[var(--c-primary-ink)] flex items-center justify-center sk-elevated">
                <ChestIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-2xl font-semibold leading-none text-[var(--c-tertiary)]">
                    Chestlist
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)]">
                    v4
                  </span>
                </div>
                <p className="text-xs font-semibold text-[var(--c-muted)] mt-1">
                  Life &amp; Finance Operating System
                </p>
              </div>
            </div>

            <h2 className="font-display text-3xl font-medium leading-tight text-[var(--c-tertiary)] pt-2">
              Open your chest and continue your quiet rhythm.
            </h2>
            <p className="text-sm text-[var(--c-muted)] leading-relaxed font-medium">
              All eight spaces—budget pacing, Alkansya savings, time blocks, energy &amp; cycle,
              PIN-locked diary, library, learning, and bucket list—waiting right where you left
              them.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {PRIMARY_SPACES.slice(0, 6).map((space) => (
              <div
                key={space.id}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] bg-[var(--c-card-pure)] border border-[var(--c-border)]"
              >
                <Icon3D name={SPACE_ICON_3D[space.id]} size={22} />
                <span className="text-xs font-bold text-[var(--c-tertiary)] truncate">
                  {space.label}
                </span>
              </div>
            ))}
          </div>
        </motion.aside>

        {/* Right Sign-In Ceramic Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={`lg:col-span-6 w-full max-w-[460px] mx-auto chest-v4-card p-6 sm:p-8 relative ${
            isShaking ? 'animate-pin-shake' : ''
          }`}
        >
          <div className="text-center lg:text-left mb-6">
            <h1 className="font-display text-2xl sm:text-3xl font-medium text-[var(--c-tertiary)]">
              Welcome back.
            </h1>
            <p className="text-xs font-medium text-[var(--c-muted)] mt-1">
              Sign in with your account or launch Demo Mode for an instant walkthrough.
            </p>
          </div>

          {isLocked && (
            <div className="mb-5 p-3.5 rounded-[14px] bg-[var(--c-warning-soft)] border border-[var(--c-border-strong)] text-[var(--color-warning)] text-xs font-semibold flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0" />
              <div>
                <p>Too many failed attempts.</p>
                <p className="text-[12px] font-normal">
                  Please wait <span className="font-bold tabular-numbers">{lockoutSeconds}</span>{' '}
                  seconds before trying again.
                </p>
              </div>
            </div>
          )}

          {errorMessage && !isLocked && (
            <div
              className="mb-5 p-3 rounded-[14px] bg-[var(--c-alert-soft)] border border-[var(--c-border-strong)] text-[var(--c-alert)] text-xs font-semibold flex items-center justify-between gap-2"
              role="alert"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {retryAction && (
                <button
                  type="button"
                  onClick={() => retryAction()}
                  disabled={isSubmitting}
                  className="px-2.5 py-1 rounded-[8px] bg-[var(--c-alert)] text-white font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold text-[var(--c-tertiary)] mb-1.5"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                disabled={isLocked}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="chest-input w-full text-sm py-2.5 px-3.5"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-bold text-[var(--c-tertiary)]"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setIsForgotModalOpen(true)}
                  className="text-xs text-[var(--c-primary-ink)] font-bold hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  disabled={isLocked}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="chest-input w-full text-sm py-2.5 px-3.5 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--c-muted)] hover:text-[var(--c-tertiary)] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <input
                id="keep-signed-in"
                type="checkbox"
                checked={keepSignedIn}
                onChange={(e) => setKeepSignedIn(e.target.checked)}
                className="w-4 h-4 rounded-xs accent-[var(--c-primary-btn)] cursor-pointer"
              />
              <label
                htmlFor="keep-signed-in"
                className="text-xs font-semibold text-[var(--c-muted)] cursor-pointer select-none"
              >
                Keep me signed in
              </label>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting || isLocked}
                className="w-full min-h-[46px] chest-button-primary py-2.5 px-6 text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Logging in...' : 'Log in'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          {api.isLocalAuthMode ? (
            <div className="mt-5 space-y-2.5">
              <div className="relative flex items-center justify-center my-4">
                <div className="border-t border-[var(--c-border-strong)] w-full" />
                <span className="bg-[var(--c-card)] px-3 text-xs font-semibold text-[var(--c-muted)] absolute">
                  quick preview
                </span>
              </div>

              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={isSubmitting || isLocked}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[14px] border border-[var(--c-border-strong)] bg-[var(--c-primary-soft)] hover:brightness-97 transition-all flex items-center justify-center gap-2 text-xs font-extrabold text-[var(--c-primary-ink)] cursor-pointer sk-elevated disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>Try Demo Account</span>
              </button>
              <p className="text-[12px] text-center text-[var(--c-muted)] leading-relaxed font-medium">
                Sample pesos data &amp; diary preloaded ({api.DEMO_ACCOUNT_EMAIL} · Notes PIN 1234).
                Stored locally in your browser.
              </p>
            </div>
          ) : ENABLED_OAUTH_PROVIDERS.length === 0 ? null : (
            <>
              <div className="relative flex items-center justify-center my-5">
                <div className="border-t border-[var(--c-border-strong)] w-full" />
                <span className="bg-[var(--c-card)] px-3 text-xs font-semibold text-[var(--c-muted)] absolute">
                  or continue with
                </span>
              </div>

              <div
                className={`grid gap-3 ${
                  ENABLED_OAUTH_PROVIDERS.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {ENABLED_OAUTH_PROVIDERS.includes('google') && (
                  <button
                    type="button"
                    onClick={() => handleSocialSignIn('google')}
                    disabled={isLocked}
                    className="min-h-[44px] px-3 py-2 rounded-[13px] border border-[var(--c-border-strong)] bg-[var(--c-card-pure)] hover:bg-[var(--c-soft)] transition-colors flex items-center justify-center gap-2 text-xs font-bold text-[var(--c-tertiary)] cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Google</span>
                  </button>
                )}

                {ENABLED_OAUTH_PROVIDERS.includes('apple') && (
                  <button
                    type="button"
                    onClick={() => handleSocialSignIn('apple')}
                    disabled={isLocked}
                    className="min-h-[44px] px-3 py-2 rounded-[13px] border border-[var(--c-border-strong)] bg-[var(--c-card-pure)] hover:bg-[var(--c-soft)] transition-colors flex items-center justify-center gap-2 text-xs font-bold text-[var(--c-tertiary)] cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.87c.62-.75 1.04-1.8 0.92-2.87-.9.04-1.99.6-2.63 1.35-.58.67-1.09 1.74-.96 2.78 1 .08 2.05-.51 2.67-1.26z" />
                    </svg>
                    <span>Apple</span>
                  </button>
                )}
              </div>
            </>
          )}

          {onGoToSignUp && (
            <div className="pt-5 mt-5 border-t border-[var(--c-border)] text-center">
              <p className="text-xs font-semibold text-[var(--c-muted)]">
                New to Chestlist?{' '}
                <button
                  type="button"
                  onClick={onGoToSignUp}
                  className="text-[var(--c-primary-ink)] font-extrabold hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </p>
            </div>
          )}
        </motion.div>
      </div>

      <div className="max-w-5xl w-full mx-auto text-center text-xs font-semibold text-[var(--c-muted)]">
        Chestlist v4 · Warm matte life &amp; finance workspace
      </div>

      {/* FORGOT PASSWORD MODAL */}
      {isForgotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-modal-title"
        >
          <div className="relative w-full max-w-sm chest-v4-card p-6">
            <button
              type="button"
              onClick={() => setIsForgotModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[var(--c-muted)] hover:text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-[var(--c-primary-soft)] border border-[var(--c-border-strong)] flex items-center justify-center text-[var(--c-primary-ink)] mx-auto mb-3">
              <Mail className="w-6 h-6" />
            </div>

            <h3
              id="forgot-modal-title"
              className="font-display text-lg font-medium text-center text-[var(--c-tertiary)]"
            >
              Reset your password
            </h3>
            <p className="text-xs text-[var(--c-muted)] text-center mt-1 mb-4 leading-relaxed font-medium">
              Enter your email and we&apos;ll send a reset link to help you get back into your
              account.
            </p>

            {forgotSubmitted ? (
              <div className="p-4 rounded-[14px] bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)] text-xs font-bold text-center flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Reset link sent! Check your inbox.</span>
              </div>
            ) : (
              <form onSubmit={handleSendResetLink} className="space-y-4">
                {forgotError && (
                  <div
                    className="p-2.5 rounded-[12px] bg-[var(--c-alert-soft)] border border-[var(--c-border-strong)] text-[var(--c-alert)] text-xs font-semibold flex items-center justify-between gap-2"
                    role="alert"
                  >
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{forgotError}</span>
                    </div>
                    {forgotError === api.GENERIC_USER_ERROR && (
                      <button
                        type="button"
                        onClick={performSendResetLink}
                        disabled={isSendingReset}
                        className="px-2 py-0.5 rounded-[6px] bg-[var(--c-alert)] text-white font-semibold cursor-pointer shrink-0"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
                <div>
                  <input
                    type="email"
                    required
                    placeholder="name@example.com"
                    value={forgotEmail}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      if (forgotError) setForgotError(null);
                    }}
                    className="chest-input w-full text-sm py-2 px-3"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsForgotModalOpen(false)}
                    className="chest-button-secondary py-2 px-4 text-xs font-bold cursor-pointer flex-1"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSendingReset}
                    className="chest-button-primary py-2 px-4 text-xs font-bold cursor-pointer flex-1 disabled:opacity-50"
                  >
                    {isSendingReset ? 'Sending...' : 'Send link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
