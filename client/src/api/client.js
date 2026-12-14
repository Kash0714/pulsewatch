import axios from 'axios';

const TOKEN_KEY = 'pulsewatch_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL
    ? `${import.meta.env.VITE_API_URL}/api`
    : '/api',
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// An expired token on a protected call sends the person back to sign in
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthCall = err.config?.url?.startsWith('/auth/');
    if (err.response?.status === 401 && !isAuthCall) {
      tokenStore.clear();
      window.location.assign('/login');
    }
    return Promise.reject(err);
  }
);

/** Turns an axios error into { message, fields } for display. */
export function parseError(err) {
  const data = err.response?.data;
  const fields = {};
  (data?.errors || []).forEach((e) => { fields[e.field] = e.message; });
  const message = data?.message || (err.request ? 'Cannot reach the server. Check your connection.' : 'Something went wrong');
  return { message, fields };
}

export default api;
