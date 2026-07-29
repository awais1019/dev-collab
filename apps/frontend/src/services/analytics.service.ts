import { api } from "./api.js";
import type { TAnalyticsResponse } from "@dev-collab/shared";

export async function fetchTeamAnalyticsRequest(
  teamId: string,
): Promise<TAnalyticsResponse> {
  const res = await api.get<{ analytics: TAnalyticsResponse }>(
    `/teams/${teamId}/analytics`,
  );
  return res.data.analytics;
}
