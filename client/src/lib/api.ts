import axios from 'axios';

// Instanță axios configurată cu baseURL și interceptor pentru token
const api = axios.create({
  baseURL: '/api',
});

// Adaugă automat Bearer token la fiecare request dacă există în localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('billtracker_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
