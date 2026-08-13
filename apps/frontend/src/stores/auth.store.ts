import { ref, computed } from "vue";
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
  verifyEmailRequest,
  resendVerificationRequest,
} from "../services/auth.service.js";

export const useAuthStore = defineStore("auth", () => {
  // state
  const user = ref<TAuthUser | null>(null);
  const accessToken = ref<string | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  // separate from isLoading — resend can be triggered from LoginView while
  // a login submission's own isLoading is unrelated (or already settled)
  const resendLoading = ref(false);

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
      // no tokens issued here anymore — the account can't log in until the
      // email is verified, so there's nothing to set on user/accessToken
      const res = await registerRequest(input);
      toast.success(res.message);
      // returned so the view can show which address to resend to — was
      // previously discarded, forcing RegisterView to immediately bounce
      // to /login with no memory of the submitted email
      return res;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Registration failed";
      error.value = message;
      toast.error(message);
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function verifyEmail(token: string) {
    const res = await verifyEmailRequest(token);
    user.value = res.user;
    accessToken.value = res.accessToken;
  }

  async function resendVerification(email: string) {
    resendLoading.value = true;
    error.value = null;
    try {
      await resendVerificationRequest(email);
      toast.success(
        "If that email exists and is unverified, a new verification link has been sent.",
      );
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to resend verification email";
      error.value = message;
      toast.error(message);
      throw err;
    } finally {
      resendLoading.value = false;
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
      error.value = null;
      resetOtherStores();
      toast.success("Logged out");
    }
  }

  // Clears every other Pinia store's cached data on logout. Without this,
  // logging in as a different user in the same tab briefly (or not so
  // briefly) shows the PREVIOUS user's teams/projects/tasks/comments/
  // notifications/activity until each view happens to refetch. Imported
  // and called lazily inside the function (not at module top level) —
  // team.store.ts already imports this store for
  // currentUserRoleInCurrentTeam, so a top-level import here would create
  // a real circular import.
  async function resetOtherStores() {
    const [
      { useTeamStore },
      { useProjectStore },
      { useTaskStore },
      { useCommentStore },
      { useNotificationStore },
      { useActivityStore },
    ] = await Promise.all([
      import("./team.store.js"),
      import("./project.store.js"),
      import("./task.store.js"),
      import("./comment.store.js"),
      import("./notification.store.js"),
      import("./activity.store.js"),
    ]);
    useTeamStore().reset();
    useProjectStore().reset();
    useTaskStore().reset();
    useCommentStore().reset();
    useNotificationStore().reset();
    useActivityStore().reset();
  }

  async function fetchMe() {
    const res = await meRequest();
    user.value = res.user;
  }

  // Single-flight guard: refresh tokens rotate on every use (server-side),
  // so two simultaneous callers — main.ts's boot-time initAuth() and the
  // axios interceptor's 401 handler are the two that exist today — must
  // never fire two independent requests; the second would present an
  // already-rotated, dead token. Every concurrent caller awaits the SAME
  // in-flight request. (Previously api.ts had its own separate copy of
  // this same guard, which didn't know about this one — two uncoordinated
  // guards were no guard at all between initAuth() and the interceptor,
  // which is exactly what let OAuthCallbackView's now-removed redundant
  // call slip through.)
  let refreshPromise: ReturnType<typeof refreshRequest> | null = null;
  async function tryRefresh() {
    if (!refreshPromise) {
      refreshPromise = refreshRequest().finally(() => {
        refreshPromise = null;
      });
    }
    const res = await refreshPromise;
    accessToken.value = res.accessToken;
  }

  return {
    user,
    accessToken,
    isLoading,
    resendLoading,
    error,
    isAuthenticated,
    register,
    verifyEmail,
    resendVerification,
    login,
    logout,
    fetchMe,
    tryRefresh,
    initAuth,
  };
});
