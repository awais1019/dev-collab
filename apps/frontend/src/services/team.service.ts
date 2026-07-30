import { api } from "./api.js";
import type {
  CreateTeamInput,
  UpdateTeamInput,
  AddMemberInput,
  UpdateMemberRoleInput,
  TTeamResponse,
  TTeamListResponse,
  TEligibleUserResponse,
} from "@dev-collab/shared";

export async function fetchTeamsRequest(params?: {
  search?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "name" | "createdAt" | "projectCount" | "memberCount";
  sortOrder?: "asc" | "desc";
}): Promise<TTeamListResponse> {
  const res = await api.get<TTeamListResponse>("/teams", { params });
  return res.data;
}

export async function fetchTeamByIdRequest(id: string): Promise<TTeamResponse> {
  const res = await api.get<{ team: TTeamResponse }>(`/teams/${id}`);
  return res.data.team;
}

export async function createTeamRequest(
  input: CreateTeamInput,
): Promise<TTeamResponse> {
  const res = await api.post<{ team: TTeamResponse }>("/teams", input);
  return res.data.team;
}

export async function updateTeamRequest(
  id: string,
  input: UpdateTeamInput,
): Promise<TTeamResponse> {
  const res = await api.patch<{ team: TTeamResponse }>(`/teams/${id}`, input);
  return res.data.team;
}

export async function deleteTeamRequest(id: string): Promise<void> {
  await api.delete(`/teams/${id}`);
}

export async function addMemberRequest(
  teamId: string,
  input: AddMemberInput,
): Promise<TTeamResponse> {
  const res = await api.post<{ team: TTeamResponse }>(
    `/teams/${teamId}/members`,
    input,
  );
  return res.data.team;
}

export async function removeMemberRequest(
  teamId: string,
  userId: string,
): Promise<TTeamResponse> {
  const res = await api.delete<{ team: TTeamResponse }>(
    `/teams/${teamId}/members/${userId}`,
  );
  return res.data.team;
}

export async function fetchEligibleMembersRequest(
  teamId: string,
  search?: string,
): Promise<TEligibleUserResponse[]> {
  const res = await api.get<{ users: TEligibleUserResponse[] }>(
    `/teams/${teamId}/eligible-members`,
    { params: { search } },
  );
  return res.data.users;
}

export async function updateMemberRoleRequest(
  teamId: string,
  userId: string,
  input: UpdateMemberRoleInput,
): Promise<TTeamResponse> {
  const res = await api.patch<{ team: TTeamResponse }>(
    `/teams/${teamId}/members/${userId}/role`,
    input,
  );
  return res.data.team;
}
