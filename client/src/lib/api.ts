import axios from 'axios';

export const TOKEN_KEY = 'vireo_token';

// Axios instance with the API base URL and an auth token interceptor
const api = axios.create({
  baseURL: '/api',
  timeout: 20_000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Fired when the server says the saved session is no longer valid. */
export const SESSION_EXPIRED_EVENT = 'vireo:session-expired';

api.interceptors.response.use(undefined, (err) => {
  const sent = axios.isAxiosError(err) && err.response?.status === 401 ? err.config?.headers.Authorization : null;
  // Only the current session: a late answer for an old one mustn't sign the new one out.
  if (sent && sent === `Bearer ${localStorage.getItem(TOKEN_KEY)}`) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  return Promise.reject(err);
});

/** The service worker keeps recent answers for offline use. They belong to one account, so they go when it changes. */
export function clearOfflineData() {
  if ('caches' in window) void caches.delete('vireo-api').catch(() => {});
}

/** The friendliest message we can get out of an API error. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
    if (err.code === 'ECONNABORTED') return 'That took too long. Check your connection and try again.';
    if (!err.response) return 'You seem to be offline. Check your connection.';
  }
  return fallback;
}

/** Field name the API flagged as invalid, if any. */
export function apiErrorField(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) return (err.response?.data as { field?: string } | undefined)?.field;
  return undefined;
}

export default api;
