// Inside Teajia's iPhone app, once someone is signed in, ask the app for its
// push token (it asks the person once whether Teajia may send alerts) and keep
// it on the server. Adrian, 2026-12-15: "inside the app you should get alerts
// right away".
import { useEffect } from 'react';
import { hasToken } from '../lib/api';
import { phoneApp, savePushDevice } from '../lib/phonePush';
import { useAuth } from './useAuth';

export function usePhonePush(): void {
  const { user, isSessionReady } = useAuth();
  const signedIn = Boolean(user) && isSessionReady && hasToken();
  useEffect(() => {
    const app = phoneApp();
    if (!app || !signedIn) return;
    const onToken = (event: Event) => {
      const detail = (event as CustomEvent<{ token?: string; environment?: string }>).detail;
      if (detail?.token) void savePushDevice(detail.token, detail.environment).catch(() => undefined);
    };
    window.addEventListener('teajia-push-token', onToken);
    app.postMessage({ ask: 'token' });
    return () => window.removeEventListener('teajia-push-token', onToken);
  }, [signedIn]);
}
