import { useCallback, useEffect, useState } from 'react';
import { AdminQueue } from '@/src/components/AdminQueue';
import { AuthScreen } from '@/src/components/AuthScreen';
import { CustomerPortal } from '@/src/components/CustomerPortal';
import type { HealthStatus, UserProfile } from '@/src/types/ticket';
import { fetchHealth, logoutUser, setAccessToken } from '@/src/utils/api';

function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === '/admin';
}

export default function App() {
  const [pathname, setPathname] = useState<string>(
    () => window.location.pathname,
  );
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [restrictedNotice, setRestrictedNotice] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    const result = await fetchHealth();
    if (result.ok) {
      setHealth(result.data);
    } else {
      setHealth({
        configured: false,
        schemaReady: false,
        missingSecrets: [],
        urlIssue:
          'Could not reach the backend API (/api/health). Make sure the server or Vercel serverless function is deployed and running.',
      });
    }
    setHealthLoading(false);
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((targetPath: string) => {
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
      setPathname(targetPath);
    }
    window.scrollTo({ top: 0 });
  }, []);

  // Guard /admin for signed-in non-admin customers
  useEffect(() => {
    if (user && isAdminPath(pathname) && user.role !== 'admin') {
      setRestrictedNotice(
        'Agent queue access is restricted to the administrator account.',
      );
      navigateTo('/');
    } else if (user && user.role === 'customer' && !isAdminPath(pathname)) {
      // Keep notice visible briefly if redirected
    }
  }, [user, pathname, navigateTo]);

  const handleAuthenticated = useCallback(
    (authenticatedUser: UserProfile) => {
      setUser(authenticatedUser);
      setAuthNotice(null);
      setRestrictedNotice(null);
      if (authenticatedUser.role === 'admin') {
        navigateTo('/admin');
      } else {
        navigateTo('/');
      }
    },
    [navigateTo],
  );

  const handleSignOut = useCallback(async () => {
    await logoutUser().catch(() => {});
    setAccessToken(null);
    setUser(null);
    setAuthNotice(null);
    setRestrictedNotice(null);
    navigateTo('/');
  }, [navigateTo]);

  const handleSessionExpired = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setAuthNotice('Your session expired. Please sign in again.');
    navigateTo('/');
  }, [navigateTo]);

  if (!health || !health.configured || !health.schemaReady || !user) {
    return (
      <AuthScreen
        health={health}
        healthLoading={healthLoading}
        onRecheckHealth={() => void checkHealth()}
        onAuthenticated={handleAuthenticated}
        notice={authNotice}
      />
    );
  }

  if (user.role === 'admin') {
    return (
      <AdminQueue
        user={user}
        onSignOut={() => void handleSignOut()}
        onSessionExpired={handleSessionExpired}
      />
    );
  }

  return (
    <CustomerPortal
      user={user}
      onSignOut={() => void handleSignOut()}
      onSessionExpired={handleSessionExpired}
      restrictedNotice={restrictedNotice}
    />
  );
}
