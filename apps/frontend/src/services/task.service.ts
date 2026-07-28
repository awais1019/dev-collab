import { api } from "./api.js";
import type {
  CreateTaskInput,
  UpdateTaskInput,
  TTaskResponse,
} from "@dev-collab/shared";

export async function fetchTasksRequest(
  projectId: string,
  status?: string,
): Promise<TTaskResponse[]> {
  const res = await api.get<{ tasks: TTaskResponse[] }>(
    `/projects/${projectId}/tasks`,
    {
      params: status ? { status } : {},
    },
  );
  return res.data.tasks;
}

export async function fetchTaskByIdRequest(id: string): Promise<TTaskResponse> {
  const res = await api.get<{ task: TTaskResponse }>(`/tasks/${id}`);
  return res.data.task;
}

export async function createTaskRequest(
  projectId: string,
  input: CreateTaskInput,
): Promise<TTaskResponse> {
  const res = await api.post<{ task: TTaskResponse }>(
    `/projects/${projectId}/tasks`,
    input,
  );
  return res.data.task;
}

export async function updateTaskRequest(
  id: string,
  input: UpdateTaskInput,
): Promise<TTaskResponse> {
  const res = await api.patch<{ task: TTaskResponse }>(`/tasks/${id}`, input);
  return res.data.task;
}

export async function changeStatusRequest(
  id: string,
  status: TTaskResponse["status"],
): Promise<TTaskResponse> {
  const res = await api.patch<{ task: TTaskResponse }>(`/tasks/${id}/status`, {
    status,
  });
  return res.data.task;
}

export async function changeAssigneesRequest(
  id: string,
  assignees: string[],
): Promise<TTaskResponse> {
  const res = await api.patch<{ task: TTaskResponse }>(
    `/tasks/${id}/assignees`,
    { assignees },
  );
  return res.data.task;
}

export async function deleteTaskRequest(id: string): Promise<void> {
  await api.delete(`/tasks/${id}`);
}
