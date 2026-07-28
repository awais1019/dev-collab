<script setup lang="ts">
import { useNotificationStore } from "../stores/notification.store.js";
import NotificationItem from "./NotificationItem.vue";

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
        class="text-xs text-blue-600"
        @click="handleMarkAllRead"
      >
        Mark all read
      </button>
    </div>

    <p v-if="notificationStore.loading" class="text-xs text-gray-500 px-3 py-4">
      Loading...
    </p>
    <p
      v-else-if="notificationStore.error"
      class="text-xs text-red-500 px-3 py-4"
    >
      {{ notificationStore.error }}
    </p>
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
