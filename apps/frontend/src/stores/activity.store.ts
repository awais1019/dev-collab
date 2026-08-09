import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type { TActivityLogResponse } from "@dev-collab/shared";
import { fetchTaskActivityRequest } from "../services/activity.service.js";

// keyed by taskId, same reasoning as comment.store.ts — multiple TaskCards
// can be expanded at once, each with its own feed/cursor/loading/error state.
// Read-only (no mutations), so unlike comment.store.ts there's no
// create/delete action here.
export const useActivityStore = defineStore("activity", () => {
  const activitiesByTask = ref<Record<string, TActivityLogResponse[]>>({});
  const nextCursorByTask = ref<Record<string, string | null>>({});
  const loadingByTask = ref<Record<string, boolean>>({});
  const errorByTask = ref<Record<string, string | null>>({});

  async function fetchActivity(taskId: string) {
    loadingByTask.value[taskId] = true;
    errorByTask.value[taskId] = null;
    try {
      const { activities, nextCursor } = await fetchTaskActivityRequest(taskId);
      activitiesByTask.value[taskId] = activities;
      nextCursorByTask.value[taskId] = nextCursor;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load activity";
      errorByTask.value[taskId] = message;
      toast.error(message);
    } finally {
      loadingByTask.value[taskId] = false;
    }
  }

  async function loadMoreActivity(taskId: string) {
    const cursor = nextCursorByTask.value[taskId];
    if (!cursor) return;

    loadingByTask.value[taskId] = true;
    errorByTask.value[taskId] = null;
    try {
      const { activities, nextCursor } = await fetchTaskActivityRequest(
        taskId,
        cursor,
      );
      activitiesByTask.value[taskId] = [
        ...(activitiesByTask.value[taskId] ?? []),
        ...activities,
      ];
      nextCursorByTask.value[taskId] = nextCursor;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to load more activity";
      errorByTask.value[taskId] = message;
      toast.error(message);
    } finally {
      loadingByTask.value[taskId] = false;
    }
  }

  // called from authStore.logout() — see team.store.ts's reset().
  function reset() {
    activitiesByTask.value = {};
    nextCursorByTask.value = {};
    loadingByTask.value = {};
    errorByTask.value = {};
  }

  return {
    activitiesByTask,
    nextCursorByTask,
    loadingByTask,
    errorByTask,
    fetchActivity,
    loadMoreActivity,
    reset,
  };
});
