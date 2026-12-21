import axios from 'axios';

// Axios instance with the API base URL and an auth token interceptor
const api = axios.create({
  baseURL: '/api',
});

// Attach the Bearer token from localStorage to every request, if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('billtracker_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
