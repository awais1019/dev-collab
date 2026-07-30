import { api } from "./api.js";
import type {
  CreateTaskInput,
  UpdateTaskInput,
  TTaskResponse,
  TTaskListResponse,
} from "@dev-collab/shared";

export async function fetchTasksRequest(
  projectId: string,
  params?: {
    search?: string;
    page?: number;
    pageSize?: number;
    sortBy?: "title" | "priority" | "dueDate" | "createdAt";
    sortOrder?: "asc" | "desc";
    status?: "todo" | "in-progress" | "done";
  },
): Promise<TTaskListResponse> {
  const res = await api.get<TTaskListResponse>(`/projects/${projectId}/tasks`, {
    params,
  });
  return res.data;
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

export async function uploadAttachmentRequest(
  taskId: string,
  file: File,
): Promise<TTaskResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await api.post<{ task: TTaskResponse }>(
    `/tasks/${taskId}/attachments`,
    formData,
  );
  return res.data.task;
}

export async function deleteAttachmentRequest(
  taskId: string,
  attachmentId: string,
): Promise<TTaskResponse> {
  const res = await api.delete<{ task: TTaskResponse }>(
    `/tasks/${taskId}/attachments/${attachmentId}`,
  );
  return res.data.task;
}

// access tokens live in memory only (never localStorage) — a plain
// <a href> to this endpoint would carry no Authorization header and 401.
// Fetch as a blob through the authenticated `api` instance instead; the
// caller triggers the actual browser download from the returned blob.
export async function downloadAttachmentRequest(
  taskId: string,
  attachmentId: string,
): Promise<Blob> {
  const res = await api.get<Blob>(
    `/tasks/${taskId}/attachments/${attachmentId}`,
    {
      responseType: "blob",
    },
  );
  return res.data;
}
