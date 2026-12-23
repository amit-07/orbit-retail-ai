import {
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  type HealthStatus,
  MIN_PASSWORD_LENGTH,
  type UserProfile,
} from '@/src/types/ticket';
import {
  fetchSchemaSql,
  loginUser,
  setAccessToken,
  signupUser,
} from '@/src/utils/api';
import { isValidEmail } from '@/src/utils/format';
import { InlineErrorAlert } from './InlineErrorAlert';

type AuthMode = 'login' | 'signup';

interface AuthScreenProps {
  health: HealthStatus | null;
  healthLoading: boolean;
  onRecheckHealth: () => void;
  onAuthenticated: (user: UserProfile) => void;
  defaultMode?: AuthMode;
  notice?: string | null;
}

export function AuthScreen({
  health,
  healthLoading,
  onRecheckHealth,
  onAuthenticated,
  defaultMode = 'login',
  notice,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(notice ?? null);

  const [sqlText, setSqlText] = useState('');
  const [sqlCopied, setSqlCopied] = useState(false);

  const needsSecrets = Boolean(health && !health.configured);
  const needsSchema = Boolean(health && health.configured && !health.schemaReady);

  useEffect(() => {
    if (!needsSchema || sqlText) return;
    void fetchSchemaSql().then((res) => {
      if (res.ok) setSqlText(res.data.sql);
    });
  }, [needsSchema, sqlText]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  };

  const handleCopySql = async () => {
    if (!sqlText) return;
    try {
      await navigator.clipboard.writeText(sqlText);
      setSqlCopied(true);
      window.setTimeout(() => setSqlCopied(false), 2000);
    } catch {
      setSqlCopied(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    if (mode === 'signup' && trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'signup' && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (mode === 'login' && !password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const result = await signupUser({
          name: trimmedName,
          email: trimmedEmail,
          password,
        });

        if (!result.ok) {
          if (result.code === 'SCHEMA_MISSING' || result.code === 'SUPABASE_NOT_CONFIGURED') {
            onRecheckHealth();
          }
          setError(result.error);
          return;
        }

        if (result.data.requiresLogin || !result.data.accessToken || !result.data.user) {
          setMode('login');
          setPassword('');
          setInfoMessage(
            result.data.message || 'Account created. Please sign in to continue.',
          );
          return;
        }

        setAccessToken(result.data.accessToken);
        onAuthenticated(result.data.user);
      } else {
        const result = await loginUser({ email: trimmedEmail, password });
        if (!result.ok) {
          if (result.code === 'SCHEMA_MISSING' || result.code === 'SUPABASE_NOT_CONFIGURED') {
            onRecheckHealth();
          }
          setError(result.error);
          return;
        }

        setAccessToken(result.data.accessToken);
        onAuthenticated(result.data.user);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9]">
      <header className="bg-white border-b border-[#E2E5EB]">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0">
            Orbit Retail
          </span>
          <span className="text-xs text-[#6B7280] whitespace-nowrap">
            Support Portal
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        {healthLoading && !health ? (
          <div className="flex items-center gap-2.5 text-sm text-[#4B5563]">
            <Loader2 className="h-4 w-4 animate-spin text-[#1E40AF]" />
            <span>Connecting to support portal...</span>
          </div>
        ) : needsSecrets ? (
          <section className="w-full max-w-lg bg-white border border-[#E2E5EB] rounded-xl p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E40AF]">
                <Database className="h-4 w-4" />
                Connect Supabase
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#111827] text-balance">
                Add your Supabase secrets to get started
              </h1>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                Open AI Studio <strong>Settings → Secrets</strong>, add the
                variables below from your Supabase project, and refresh the connection.
              </p>
            </div>

            {health?.urlIssue && <InlineErrorAlert message={health.urlIssue} />}

            <dl className="divide-y divide-[#E2E5EB] border border-[#E2E5EB] rounded-lg bg-[#F9FAFB] text-sm">
              <div className="px-4 py-3 space-y-0.5">
                <dt className="font-mono text-xs font-medium text-[#111827]">
                  SUPABASE_URL
                </dt>
                <dd className="text-xs text-[#4B5563]">
                  Project Settings → API / Data API → Project URL
                </dd>
              </div>
              <div className="px-4 py-3 space-y-0.5">
                <dt className="font-mono text-xs font-medium text-[#111827]">
                  SUPABASE_SECRET_KEY{' '}
                  <span className="font-sans font-normal text-[#6B7280]">
                    (or SUPABASE_SERVICE_ROLE_KEY)
                  </span>
                </dt>
                <dd className="text-xs text-[#4B5563]">
                  Server-only secret key. Never exposed to the browser.
                </dd>
              </div>
              <div className="px-4 py-3 space-y-0.5">
                <dt className="font-mono text-xs font-medium text-[#111827]">
                  DATABASE_URL{' '}
                  <span className="font-sans font-normal text-[#6B7280]">
                    (optional)
                  </span>
                </dt>
                <dd className="text-xs text-[#4B5563]">
                  Enables automatic table creation on server startup.
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={onRecheckHealth}
              disabled={healthLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors cursor-pointer disabled:opacity-60 min-h-[44px]"
            >
              <RefreshCw
                className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`}
              />
              Check connection
            </button>
          </section>
        ) : needsSchema ? (
          <section className="w-full max-w-2xl bg-white border border-[#E2E5EB] rounded-xl p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#B45309]">
                <Database className="h-4 w-4" />
                One-time table setup
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#111827] text-balance">
                Create the support tables in Supabase
              </h1>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                Your Supabase credentials are connected, but the{' '}
                <span className="font-mono">profiles</span>,{' '}
                <span className="font-mono">tickets</span>, and{' '}
                <span className="font-mono">ticket_messages</span> tables do not
                exist yet. Copy and run this script once in your{' '}
                <strong>Supabase SQL Editor</strong> (or add{' '}
                <span className="font-mono">DATABASE_URL</span> to Secrets and
                restart).
              </p>
            </div>

            {health?.autoSchemaError && (
              <InlineErrorAlert message={health.autoSchemaError} />
            )}

            <div className="border border-[#E2E5EB] rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#F9FAFB] border-b border-[#E2E5EB]">
                <span className="font-mono text-xs text-[#4B5563]">
                  supabase/schema.sql
                </span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  disabled={!sqlText}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] rounded-md hover:bg-[#F3F4F6] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {sqlCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy SQL
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-[11px] leading-relaxed font-mono text-[#1F2937] bg-white max-h-60 overflow-auto whitespace-pre">
                {sqlText || 'Loading SQL script...'}
              </pre>
            </div>

            <button
              type="button"
              onClick={onRecheckHealth}
              disabled={healthLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors cursor-pointer disabled:opacity-60 min-h-[44px]"
            >
              <RefreshCw
                className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`}
              />
              I ran the script — check again
            </button>
          </section>
        ) : (
          <section className="w-full max-w-[440px] space-y-6">
            <div className="text-center space-y-2">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#111827] text-balance">
                {mode === 'login'
                  ? 'Sign in to Orbit Retail Support'
                  : 'Create your support account'}
              </h1>
              <p className="text-sm text-[#4B5563]">
                {mode === 'login'
                  ? 'Track your tickets, read replies, and send follow-ups.'
                  : 'Sign up once to submit requests and follow every update.'}
              </p>
            </div>

            <div className="bg-white border border-[#E2E5EB] rounded-xl p-6 sm:p-7 space-y-5">
              {/* Segmented mode switcher */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 bg-[#F0F2F5] rounded-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2 text-sm font-medium rounded transition-colors cursor-pointer min-h-[38px] ${
                    mode === 'login'
                      ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#CBD1DC]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-sm font-medium rounded transition-colors cursor-pointer min-h-[38px] ${
                    mode === 'signup'
                      ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#CBD1DC]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Create account
                </button>
              </div>

              {infoMessage && (
                <p
                  role="status"
                  className="text-xs font-medium text-[#1E40AF] bg-[#EFF4FF] border border-[#C7D7FE] rounded-md px-3.5 py-2.5"
                >
                  {infoMessage}
                </p>
              )}

              {error && <InlineErrorAlert message={error} />}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-name"
                      className="block text-sm font-medium text-[#111827]"
                    >
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Priya Nair"
                      disabled={submitting}
                      className="w-full rounded-md border border-[#CBD1DC] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 min-h-[42px]"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-email"
                    className="block text-sm font-medium text-[#111827]"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="you@example.com"
                    disabled={submitting}
                    className="w-full rounded-md border border-[#CBD1DC] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 min-h-[42px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium text-[#111827]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        mode === 'signup' ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={
                        mode === 'signup'
                          ? `At least ${MIN_PASSWORD_LENGTH} characters`
                          : 'Enter your password'
                      }
                      disabled={submitting}
                      className="w-full rounded-md border border-[#CBD1DC] bg-white pl-3.5 pr-10 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15 min-h-[42px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md transition-colors cursor-pointer disabled:opacity-60 min-h-[44px]"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === 'login' ? 'Sign in' : 'Create account'}
                </button>
              </form>
            </div>

            <p className="text-center text-xs text-[#6B7280]">
              Your tickets are private to your account and stored in Supabase.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
