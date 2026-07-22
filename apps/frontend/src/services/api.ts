import axios from "axios";
import { useAuthStore } from "../stores/auth.store.js";
import { refreshRequest } from "./auth.service.js";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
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
  (response) => response, 
  async (error) => {
    const originalRequest = error.config;
    const isExempt = AUTH_EXEMPT_PATHS.some((path) =>
      originalRequest.url?.includes(path),// success — pass through untouched
    );

    if (error.response?.status !== 401 || isExempt || originalRequest._retry) {
      return Promise.reject(error); // not a recoverable case — let it fail normally
    }

    originalRequest._retry = true; // mark so we never retry the same request twice

    const authStore = useAuthStore();

    try {
      const { accessToken } = await refreshRequest();
      authStore.setAccessToken(accessToken);
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return api(originalRequest);
    } catch (refreshErr) {
      authStore.logout(); 
      window.location.href = "/login";
      return Promise.reject(refreshErr);
    }
  },
);
