const KEY = 'edudeen_device_id';

/** A random id kept on THIS browser. It is sent only on sign-in / refresh / session calls so the API can tell
 *  "a new device" from "the same device again" (alert e-mail, signed-in devices list). It is not a credential. */
export function getDeviceId(): string | null {
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !/^[A-Za-z0-9_-]{16,80}$/.test(id)) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null; // private mode / blocked storage: the API falls back to the browser string
  }
}

/** Calls that carry the device id. */
export function wantsDeviceId(url: string | undefined): boolean {
  const u = url ?? '';
  return /\/api\/auth\/(login|social-login|refresh|verifyOtp)/.test(u)
    || /\/api\/users\/(change-password|logout-others|sessions)/.test(u);
}
