import { api } from './api.js';
import type {
  CreateUserInput,
  LoginInput,
  TAuthResponse,
  TMeResponse,
  TRefreshResponse,
} from '@dev-collab/shared';

export async function registerRequest(input: CreateUserInput): Promise<TAuthResponse> {
  const res = await api.post<TAuthResponse>('/auth/register', input);
  return res.data;
}

export async function loginRequest(input: LoginInput): Promise<TAuthResponse> {
  const res = await api.post<TAuthResponse>('/auth/login', input);
  return res.data;
}

export async function refreshRequest(): Promise<TRefreshResponse> {
  const res = await api.post<TRefreshResponse>('/auth/refresh');
  return res.data;
}

export async function logoutRequest(): Promise<void> {
  await api.post('/auth/logout');
}

export async function meRequest(): Promise<TMeResponse> {
  const res = await api.get<TMeResponse>('/auth/me');
  return res.data;
}