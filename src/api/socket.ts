import { io, type Socket } from 'socket.io-client';
import { getAuthCookie } from '@/utils/authCookie';
import { cookieAuthEnabled } from '@/utils/authMode';
import { API_BASE_URL } from '@/api/apiBase';

/** One socket per call — caller owns its lifecycle (connect on mount, disconnect on cleanup). */
export function connectActivityLogSocket(): Socket {
  const token = getAuthCookie('accessToken');
  const base = API_BASE_URL;
  return io(`${base}/activity-log`, {
    auth: { token },
    withCredentials: cookieAuthEnabled(), // cookie session: the HttpOnly cookie rides on the handshake
    transports: ['websocket', 'polling'],
  });
}
