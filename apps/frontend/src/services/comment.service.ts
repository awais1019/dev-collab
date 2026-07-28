import { api } from "./api.js";
import type { CreateCommentInput, TCommentResponse } from "@dev-collab/shared";

type TCommentsPage = {
  comments: TCommentResponse[];
  nextCursor: string | null;
};

export async function fetchCommentsRequest(
  taskId: string,
  cursor?: string,
  limit?: number,
): Promise<TCommentsPage> {
  const res = await api.get<TCommentsPage>(`/tasks/${taskId}/comments`, {
    params: {
      ...(cursor ? { cursor } : {}),
      ...(limit ? { limit } : {}),
    },
  });
  return res.data;
}

export async function createCommentRequest(
  taskId: string,
  input: CreateCommentInput,
): Promise<TCommentResponse> {
  const res = await api.post<{ comment: TCommentResponse }>(
    `/tasks/${taskId}/comments`,
    input,
  );
  return res.data.comment;
}

export async function deleteCommentRequest(id: string): Promise<void> {
  await api.delete(`/comments/${id}`);
}
