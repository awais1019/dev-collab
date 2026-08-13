import axios from "axios";
import { useAuthStore } from "../stores/auth.store.js";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
  // without this, a hung/slow backend hangs the request forever — and
  // since main.ts awaits authStore.initAuth() before mounting the app,
  // that meant a permanently blank white screen rather than a degraded one.
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const authStore = useAuthStore();
  if (authStore.accessToken) {
    config.headers.Authorization = `Bearer ${authStore.accessToken}`;
  }
  return config;
});

const AUTH_EXEMPT_PATHS = ["/auth/login", "/auth/register", "/auth/refresh"];

api.interceptors.response.use(
  (response) => response, // success — pass through untouched
  async (error) => {
    const originalRequest = error.config;
    const isExempt = AUTH_EXEMPT_PATHS.some((path) =>
      originalRequest.url?.includes(path),
    );

    if (error.response?.status !== 401 || isExempt || originalRequest._retry) {
      return Promise.reject(error); // not a recoverable case — let it fail normally
    }

    originalRequest._retry = true; // mark so we never retry the same request twice

    const authStore = useAuthStore();

    try {
      // Single-flight guard now lives on the store (auth.store.ts's
      // tryRefresh) so this 401 handler and main.ts's boot-time
      // initAuth() share one in-flight request instead of each keeping
      // its own uncoordinated copy of the same guard.
      await authStore.tryRefresh();
      if (!authStore.accessToken) {
        throw new Error("refresh did not yield a token");
      }
      originalRequest.headers.Authorization = `Bearer ${authStore.accessToken}`;
      return api(originalRequest);
    } catch (refreshErr) {
      // awaited (was previously fire-and-forget) so the outgoing
      // POST /auth/logout actually completes instead of being cancelled by
      // the navigation on the next line, and the redirect target is
      // preserved the same way router.beforeEach already does for a normal
      // requiresAuth redirect.
      await authStore.logout();
      const redirect = encodeURIComponent(
        window.location.pathname + window.location.search,
      );
      window.location.href = `/login?redirect=${redirect}`;
      return Promise.reject(refreshErr);
    }
  },
);
