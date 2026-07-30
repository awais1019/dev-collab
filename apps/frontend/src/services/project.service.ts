import { api } from "./api.js";
import type {
  CreateProjectInput,
  UpdateProjectInput,
  TProjectResponse,
  TProjectListResponse,
} from "@dev-collab/shared";

export async function fetchTeamProjectsRequest(
  teamId: string,
  params?: {
    search?: string;
    page?: number;
    pageSize?: number;
    sortBy?: "title" | "createdAt" | "taskCount";
    sortOrder?: "asc" | "desc";
    includeArchived?: boolean;
  },
): Promise<TProjectListResponse> {
  const res = await api.get<TProjectListResponse>(`/teams/${teamId}/projects`, {
    params,
  });
  return res.data;
}

export async function fetchProjectByIdRequest(
  id: string,
): Promise<TProjectResponse> {
  const res = await api.get<{ project: TProjectResponse }>(`/projects/${id}`);
  return res.data.project;
}

export async function createProjectRequest(
  teamId: string,
  input: CreateProjectInput,
): Promise<TProjectResponse> {
  const res = await api.post<{ project: TProjectResponse }>(
    `/teams/${teamId}/projects`,
    input,
  );
  return res.data.project;
}

export async function updateProjectRequest(
  id: string,
  input: UpdateProjectInput,
): Promise<TProjectResponse> {
  const res = await api.patch<{ project: TProjectResponse }>(
    `/projects/${id}`,
    input,
  );
  return res.data.project;
}

// backend soft-deletes: DELETE archives the project and returns the updated doc
export async function archiveProjectRequest(
  id: string,
): Promise<TProjectResponse> {
  const res = await api.delete<{ project: TProjectResponse }>(
    `/projects/${id}`,
  );
  return res.data.project;
}
