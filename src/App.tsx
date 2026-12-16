import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { LandingPage } from './components/landing/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { navigate, normalizeAppPath, useAppRoute } from './router/navigation';
import { authService, toAccountSummary } from './services/authService';
import { useAuthSyncStore, useWorkspaceStore } from './state/useStores';

export default function App() {
  const route = useAppRoute();
  const { setAccount, setCloudKeyMissingOnServer } = useAuthSyncStore();
  const { darkMode } = useWorkspaceStore();

  const [pwaNeedRefresh, setPwaNeedRefresh] = useState(false);
  const [recoverySignal, setRecoverySignal] = useState(0);
  const [forceAuthRecovery, setForceAuthRecovery] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  // Sync Tailwind .dark class on <html> across all routes
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Dynamic route title
  useEffect(() => {
    if (route === '/editor') {
      document.title = 'Workspace — silo-book';
    } else if (route === '/login') {
      document.title = 'Sign In — silo-book';
    } else if (route === '/signup') {
      document.title = 'Create Account — silo-book';
    } else {
      document.title = 'silo-book — Your world. Your words.';
    }
  }, [route]);

  // Register Workbox Service Worker once at root so landing visitors are precached for offline /editor launch
  useEffect(() => {
    try {
      const updateSW = registerSW({
        onNeedRefresh() {
          setPwaNeedRefresh(true);
        },
        onOfflineReady() {
          // App shell precached for offline launch
        },
      });
      updateSWRef.current = updateSW;
    } catch {
      // Ignore in environments without Service Worker support
    }
  }, []);

  // Root-level Supabase Auth hydration & OAuth/recovery transition handling
  useEffect(() => {
    let mounted = true;

    void authService.restoreSession().then((res) => {
      if (!mounted) return;
      const summary = toAccountSummary(res.data?.user ?? null);
      setAccount(summary);
    });

    const unsub = authService.onAuthStateChange((event, session) => {
      const currentRoute = normalizeAppPath(window.location.pathname);

      if (event === 'PASSWORD_RECOVERY') {
        if (currentRoute === '/editor') {
          setRecoverySignal((n) => n + 1);
        } else {
          setForceAuthRecovery(true);
          navigate('/login', { replace: true });
        }
      }

      const summary = toAccountSummary(session?.user ?? null);
      setAccount(summary);

      if (event === 'SIGNED_IN' && summary) {
        if (currentRoute === '/login' || currentRoute === '/signup') {
          setForceAuthRecovery(false);
          navigate('/editor', { replace: true });
        }
      } else if (event === 'SIGNED_OUT') {
        setForceAuthRecovery(false);
        setCloudKeyMissingOnServer(false);
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [setAccount, setCloudKeyMissingOnServer]);

  if (route === '/editor') {
    return (
      <WorkspacePage
        pwaNeedRefresh={pwaNeedRefresh}
        onDismissPwaRefresh={() => setPwaNeedRefresh(false)}
        onTriggerPwaRefresh={() => void updateSWRef.current?.(true)}
        recoverySignal={recoverySignal}
      />
    );
  }

  if (route === '/login') {
    return <AuthPage initialMode="signin" forceRecovery={forceAuthRecovery} />;
  }

  if (route === '/signup') {
    return <AuthPage initialMode="signup" forceRecovery={forceAuthRecovery} />;
  }

  return <LandingPage />;
}
