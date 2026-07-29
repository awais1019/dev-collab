import { api } from "./api.js";
import type { TActivityLogResponse } from "@dev-collab/shared";

type TActivityPage = {
  activities: TActivityLogResponse[];
  nextCursor: string | null;
};

export async function fetchTaskActivityRequest(
  taskId: string,
  cursor?: string,
  limit?: number,
): Promise<TActivityPage> {
  const res = await api.get<TActivityPage>(`/tasks/${taskId}/activity`, {
    params: {
      ...(cursor ? { cursor } : {}),
      ...(limit ? { limit } : {}),
    },
  });
  return res.data;
}
