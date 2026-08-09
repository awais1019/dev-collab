import axios from "axios";
import { useAuthStore } from "../stores/auth.store.js";
import { refreshRequest } from "./auth.service.js";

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

// Single-flight guard: refresh tokens rotate on every use (server-side), so
// if several requests 401 at once (e.g. DashboardView firing teams +
// analytics together), each independently calling refreshRequest() means
// only the first actually succeeds — the rest present the now-revoked
// token and force a spurious logout. Every concurrent 401 instead awaits
// the SAME in-flight refresh call.
let refreshPromise: ReturnType<typeof refreshRequest> | null = null;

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
      if (!refreshPromise) {
        refreshPromise = refreshRequest().finally(() => {
          refreshPromise = null;
        });
      }
      const { accessToken } = await refreshPromise;
      authStore.setAccessToken(accessToken);
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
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
