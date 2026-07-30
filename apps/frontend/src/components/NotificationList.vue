<script setup lang="ts">
import { useNotificationStore } from "../stores/notification.store.js";
import NotificationItem from "./NotificationItem.vue";
import { Skeleton } from "./ui/skeleton";

const emit = defineEmits<{
  close: [];
}>();

const notificationStore = useNotificationStore();

function handleMarkAllRead() {
  notificationStore.markAllAsRead().catch(() => {
    // notificationStore.error already set
  });
}
</script>

<template>
  <div class="w-80 max-h-96 overflow-y-auto">
    <div class="flex justify-between items-center px-3 py-2 border-b">
      <h3 class="text-sm font-semibold">Notifications</h3>
      <button
        v-if="notificationStore.unreadCount > 0"
        class="text-xs text-primary"
        @click="handleMarkAllRead"
      >
        Mark all read
      </button>
    </div>

    <div v-if="notificationStore.loading" class="px-3 py-4 space-y-2">
      <Skeleton v-for="i in 3" :key="i" class="h-10 w-full" />
    </div>
    <p
      v-else-if="notificationStore.notifications.length === 0"
      class="text-xs text-gray-500 px-3 py-4"
    >
      No notifications yet.
    </p>

    <ul v-else>
      <NotificationItem
        v-for="notification in notificationStore.notifications"
        :key="notification._id"
        :notification="notification"
        @close="emit('close')"
      />
    </ul>
  </div>
</template>
