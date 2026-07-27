import { api } from './api.js';
import type {
  CreateTeamInput,
  UpdateTeamInput,
  AddMemberInput,
  TTeamResponse,
} from '@dev-collab/shared';

export async function fetchTeamsRequest(): Promise<TTeamResponse[]> {
  const res = await api.get<{ teams: TTeamResponse[] }>('/teams');
  return res.data.teams;
}

export async function fetchTeamByIdRequest(id: string): Promise<TTeamResponse> {
  const res = await api.get<{ team: TTeamResponse }>(`/teams/${id}`);
  return res.data.team;
}

export async function createTeamRequest(input: CreateTeamInput): Promise<TTeamResponse> {
  const res = await api.post<{ team: TTeamResponse }>('/teams', input);
  return res.data.team;
}

export async function updateTeamRequest(
  id: string,
  input: UpdateTeamInput
): Promise<TTeamResponse> {
  const res = await api.patch<{ team: TTeamResponse }>(`/teams/${id}`, input);
  return res.data.team;
}

export async function deleteTeamRequest(id: string): Promise<void> {
  await api.delete(`/teams/${id}`);
}

export async function addMemberRequest(
  teamId: string,
  input: AddMemberInput
): Promise<TTeamResponse> {
  const res = await api.post<{ team: TTeamResponse }>(`/teams/${teamId}/members`, input);
  return res.data.team;
}

export async function removeMemberRequest(teamId: string, userId: string): Promise<TTeamResponse> {
  const res = await api.delete<{ team: TTeamResponse }>(`/teams/${teamId}/members/${userId}`);
  return res.data.team;
}