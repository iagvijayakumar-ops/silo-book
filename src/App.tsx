import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { WorkspacePage } from './pages/WorkspacePage';
import { useWorkspaceStore } from './state/useStores';

export default function App() {
  const { darkMode } = useWorkspaceStore();

  const [pwaNeedRefresh, setPwaNeedRefresh] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    document.title = 'silo-book — Private Offline Document Editor';
  }, []);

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

  return (
    <WorkspacePage
      pwaNeedRefresh={pwaNeedRefresh}
      onDismissPwaRefresh={() => setPwaNeedRefresh(false)}
      onTriggerPwaRefresh={() => void updateSWRef.current?.(true)}
    />
  );
}
