<script setup lang="ts">
import { useNotificationStore } from "../stores/notification.store.js";
import NotificationItem from "./NotificationItem.vue";
import FeedSkeleton from "./skeletons/FeedSkeleton.vue";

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
  <!-- w-full below sm, matching NotificationBell.vue's dual left-4/right-4
  anchor there (which gives the parent an implicit width equal to the
  viewport minus its own gutters) — a fixed w-80 fought that positioning
  and still let the panel run off the left edge of the screen even after
  being width-capped, since capping width alone doesn't fix an off-viewport
  position. sm:w-80 restores the original fixed width once the parent goes
  back to a right-only anchor at that breakpoint. -->
  <div class="w-full sm:w-80 max-h-96 overflow-y-auto">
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

    <div v-if="notificationStore.loading" class="px-3 py-4">
      <FeedSkeleton :count="3" :avatar="false" />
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
