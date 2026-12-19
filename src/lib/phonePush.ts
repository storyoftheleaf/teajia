// Teajia's iPhone app gives the site its Apple push token; the site keeps it
// against whoever is signed in (worker/src/pushDevices.ts), so what waits in
// Your Table reaches the phone right away. In a browser nothing here runs.
import { API_URL, authedFetch } from './api';

const KEPT = 'teajia_push_token';

interface AppBridge { postMessage: (message: unknown) => void }

/** The iPhone app's message line, when the page is inside it. */
export function phoneApp(): AppBridge | null {
  const handlers = (window as unknown as { webkit?: { messageHandlers?: Record<string, AppBridge> } }).webkit?.messageHandlers;
  return handlers?.teajiaPush ?? null;
}

export async function savePushDevice(token: string, environment: unknown): Promise<void> {
  await authedFetch(`${API_URL}/api/me/push-devices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, environment: environment === 'sandbox' ? 'sandbox' : 'production' }),
  });
  try { localStorage.setItem(KEPT, token); } catch { /* private mode */ }
}

/** Signing out on the phone stops its alerts. Called while the session still holds. */
export function forgetPushDevice(): void {
  let token: string | null = null;
  try { token = localStorage.getItem(KEPT); localStorage.removeItem(KEPT); } catch { return; }
  if (!token) return;
  void authedFetch(`${API_URL}/api/me/push-devices/${encodeURIComponent(token)}`, { method: 'DELETE' }).catch(() => undefined);
}
