import { api } from "./api.js";
import type {
  TAdminUserResponse,
  TAdminTeamResponse,
  TAdminStatsResponse,
} from "@dev-collab/shared";

type TAdminUsersPage = {
  users: TAdminUserResponse[];
  nextCursor: string | null;
};

type TAdminTeamsPage = {
  teams: TAdminTeamResponse[];
  nextCursor: string | null;
};

export async function fetchAdminUsersRequest(
  cursor?: string,
  limit?: number,
): Promise<TAdminUsersPage> {
  const res = await api.get<TAdminUsersPage>("/admin/users", {
    params: {
      ...(cursor ? { cursor } : {}),
      ...(limit ? { limit } : {}),
    },
  });
  return res.data;
}

export async function updateUserStatusRequest(
  id: string,
  isActive: boolean,
): Promise<TAdminUserResponse> {
  const res = await api.patch<{ user: TAdminUserResponse }>(
    `/admin/users/${id}/status`,
    { isActive },
  );
  return res.data.user;
}

export async function fetchAdminTeamsRequest(
  cursor?: string,
  limit?: number,
): Promise<TAdminTeamsPage> {
  const res = await api.get<TAdminTeamsPage>("/admin/teams", {
    params: {
      ...(cursor ? { cursor } : {}),
      ...(limit ? { limit } : {}),
    },
  });
  return res.data;
}

export async function fetchAdminStatsRequest(): Promise<TAdminStatsResponse> {
  const res = await api.get<{ stats: TAdminStatsResponse }>("/admin/stats");
  return res.data.stats;
}
