import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type { TNotificationResponse } from "@dev-collab/shared";
import {
  fetchNotificationsRequest,
  markAsReadRequest,
  markAllAsReadRequest,
} from "../services/notification.service.js";

export const useNotificationStore = defineStore("notification", () => {
  const notifications = ref<TNotificationResponse[]>([]);
  // a dedicated counter, set explicitly at fetch/mark-read time — not a
  // computed re-derived from `notifications` on every read
  const unreadCount = ref(0);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchNotifications() {
    loading.value = true;
    error.value = null;
    try {
      const { notifications: page } = await fetchNotificationsRequest();
      notifications.value = page;
      unreadCount.value = page.filter((n) => !n.read).length;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to load notifications";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
  }

  async function markAsRead(id: string) {
    const notification = notifications.value.find((n) => n._id === id);
    if (!notification || notification.read) return;

    // optimistic — flip locally and decrement before the request resolves
    notification.read = true;
    unreadCount.value = Math.max(0, unreadCount.value - 1);

    try {
      await markAsReadRequest(id);
    } catch (err: any) {
      // roll back
      notification.read = false;
      unreadCount.value += 1;
      const message =
        err.response?.data?.error ?? "Failed to mark notification as read";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function markAllAsRead() {
    const previouslyUnreadIds = notifications.value
      .filter((n) => !n.read)
      .map((n) => n._id);
    if (previouslyUnreadIds.length === 0) return;

    // optimistic
    for (const n of notifications.value) n.read = true;
    unreadCount.value = 0;

    try {
      await markAllAsReadRequest();
    } catch (err: any) {
      // roll back
      const unreadSet = new Set(previouslyUnreadIds);
      for (const n of notifications.value) {
        if (unreadSet.has(n._id)) n.read = false;
      }
      unreadCount.value = previouslyUnreadIds.length;
      const message =
        err.response?.data?.error ?? "Failed to mark all notifications as read";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  // called from authStore.logout() — see team.store.ts's reset(). Without
  // this the previous user's notifications (and unread badge count) stay
  // on screen until the bell is opened again post-login.
  function reset() {
    notifications.value = [];
    unreadCount.value = 0;
    loading.value = false;
    error.value = null;
  }

  return {
    notifications,
    unreadCount,
    loading,
    error,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    reset,
  };
});
