import { ref, computed, type ComputedRef, type Ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type {
  TAuthUser,
  CreateUserInput,
  LoginInput,
} from "@dev-collab/shared";
import {
  registerRequest,
  loginRequest,
  refreshRequest,
  logoutRequest,
  meRequest,
  updateAvatarRequest,
} from "../services/auth.service.js";

export const useAuthStore = defineStore("auth", () => {
  // state
  const user = ref<TAuthUser | null>(null);
  const accessToken = ref<string | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  // getters
  const isAuthenticated = computed(() => !!user.value && !!accessToken.value);

  // actions
  async function initAuth() {
    try {
      await tryRefresh(); // uses the httpOnly cookie to get a fresh access token
      await fetchMe(); // now that we have a valid access token, fetch the user
    } catch {
      // no valid refresh cookie exists (or it's expired/revoked) — that's fine,
      // just means the user isn't logged in; stay in the logged-out state silently
      user.value = null;
      accessToken.value = null;
    }
  }
  async function register(input: CreateUserInput) {
    isLoading.value = true;
    error.value = null;
    try {
      const res = await registerRequest(input);
      user.value = res.user;
      accessToken.value = res.accessToken;
      toast.success("Account created");
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Registration failed";
      error.value = message;
      toast.error(message);
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function login(input: LoginInput) {
    isLoading.value = true;
    error.value = null;
    try {
      const res = await loginRequest(input);
      user.value = res.user;
      accessToken.value = res.accessToken;
      toast.success("Logged in");
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Login failed";
      error.value = message;
      toast.error(message);
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function logout() {
    try {
      await logoutRequest();
    } finally {
      user.value = null;
      accessToken.value = null;
      toast.success("Logged out");
    }
  }

  async function fetchMe() {
    const res = await meRequest();
    user.value = res.user;
  }

  async function tryRefresh() {
    const res = await refreshRequest();
    accessToken.value = res.accessToken;
  }

  function setAccessToken(token: string) {
    accessToken.value = token;
  }

  async function updateAvatar(file: File) {
    error.value = null;
    try {
      user.value = await updateAvatarRequest(file);
      toast.success("Avatar updated");
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to update avatar";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  return {
    user,
    accessToken,
    isLoading,
    error,
    isAuthenticated,
    register,
    login,
    logout,
    fetchMe,
    tryRefresh,
    setAccessToken,
    initAuth,
    updateAvatar,
  };
});
