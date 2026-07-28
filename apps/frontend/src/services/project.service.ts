import { api } from "./api.js";
import type {
  CreateProjectInput,
  UpdateProjectInput,
  TProjectResponse,
} from "@dev-collab/shared";

export async function fetchTeamProjectsRequest(
  teamId: string,
  includeArchived: boolean,
): Promise<TProjectResponse[]> {
  const res = await api.get<{ projects: TProjectResponse[] }>(
    `/teams/${teamId}/projects`,
    {
      params: includeArchived ? { includeArchived: true } : {},
    },
  );
  return res.data.projects;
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
