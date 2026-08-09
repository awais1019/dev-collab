import { api } from "./api.js";
import type {
  CreateUserInput,
  LoginInput,
  TAuthResponse,
  TMeResponse,
  TRefreshResponse,
  TRegisterResponse,
} from "@dev-collab/shared";

export async function registerRequest(
  input: CreateUserInput,
): Promise<TRegisterResponse> {
  const res = await api.post<TRegisterResponse>("/auth/register", input);
  return res.data;
}

export async function verifyEmailRequest(
  token: string,
): Promise<TAuthResponse> {
  const res = await api.post<TAuthResponse>("/auth/verify-email", { token });
  return res.data;
}

export async function resendVerificationRequest(email: string): Promise<void> {
  await api.post("/auth/resend-verification", { email });
}

export async function loginRequest(input: LoginInput): Promise<TAuthResponse> {
  const res = await api.post<TAuthResponse>("/auth/login", input);
  return res.data;
}

export async function refreshRequest(): Promise<TRefreshResponse> {
  const res = await api.post<TRefreshResponse>("/auth/refresh");
  return res.data;
}

export async function logoutRequest(): Promise<void> {
  await api.post("/auth/logout");
}

export async function meRequest(): Promise<TMeResponse> {
  const res = await api.get<TMeResponse>("/auth/me");
  return res.data;
}

// updateAvatarRequest was removed along with the upload UI that called it
// (out of scope for this release) — the backend PATCH /auth/me/avatar
// route is untouched.
