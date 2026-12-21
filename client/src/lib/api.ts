import axios from 'axios';

export const TOKEN_KEY = 'vireo_token';
const LEGACY_TOKEN_KEY = 'billtracker_token';

// One-time move from the old storage key
const legacy = localStorage.getItem(LEGACY_TOKEN_KEY);
if (legacy && !localStorage.getItem(TOKEN_KEY)) localStorage.setItem(TOKEN_KEY, legacy);
localStorage.removeItem(LEGACY_TOKEN_KEY);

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
