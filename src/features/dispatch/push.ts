// Phone/browser push for new-order alerts (Firebase Cloud Messaging, web). Optional: only when the website is
// built with the VITE_FIREBASE_* settings (see edudeen_api docs/dispatch-setup.md). The Firebase library is loaded
// on demand, so pages that never enable alerts don't download it.
import { apiRegisterDeviceToken } from '@/api/services/dispatch';

const env = import.meta.env as Record<string, string | undefined>;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
const vapidKey = env.VITE_FIREBASE_VAPID_KEY;

export const pushConfigured = (): boolean =>
  !!(config.apiKey && config.projectId && config.messagingSenderId && config.appId && vapidKey) &&
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;

export type PushResult = 'enabled' | 'denied' | 'unsupported' | 'not_configured' | 'failed';

/** Asks for notification permission and registers this device for pushes. Call from a click handler. */
export async function enablePush(): Promise<PushResult> {
  if (!pushConfigured()) return typeof window !== 'undefined' && 'Notification' in window ? 'not_configured' : 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';
    const registration = (await navigator.serviceWorker.getRegistration('/')) ?? (await navigator.serviceWorker.register('/sw.js'));
    const [{ initializeApp, getApps }, { getMessaging, getToken, isSupported }] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
    if (!(await isSupported())) return 'unsupported';
    const app = getApps()[0] ?? initializeApp(config);
    const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
    if (!token) return 'failed';
    await apiRegisterDeviceToken(token);
    return 'enabled';
  } catch {
    return 'failed';
  }
}

/** Browser notification permission right now ('default' | 'granted' | 'denied' | 'unsupported'). */
export function pushPermission(): NotificationPermission | 'unsupported' {
  return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
}
