import { api } from "./api.js";
import type { TNotificationResponse } from "@dev-collab/shared";

type TNotificationsPage = {
  notifications: TNotificationResponse[];
  nextCursor: string | null;
};

export async function fetchNotificationsRequest(
  cursor?: string,
  limit?: number,
): Promise<TNotificationsPage> {
  const res = await api.get<TNotificationsPage>("/notifications", {
    params: {
      ...(cursor ? { cursor } : {}),
      ...(limit ? { limit } : {}),
    },
  });
  return res.data;
}

export async function markAsReadRequest(
  id: string,
): Promise<TNotificationResponse> {
  const res = await api.patch<{ notification: TNotificationResponse }>(
    `/notifications/${id}/read`,
  );
  return res.data.notification;
}

export async function markAllAsReadRequest(): Promise<void> {
  await api.patch("/notifications/read-all");
}
