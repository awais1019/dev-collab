<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { useNotificationStore } from "../stores/notification.store.js";
import NotificationList from "./NotificationList.vue";

const notificationStore = useNotificationStore();

const isOpen = ref(false);
const rootRef = ref<HTMLElement | null>(null);

function toggleDropdown() {
  isOpen.value = !isOpen.value;
  // fetch every time it opens (not just the first time) — freshest state,
  // simplest to reason about. Closing never refetches.
  if (isOpen.value) {
    notificationStore.fetchNotifications();
  }
}

function handleClickOutside(event: MouseEvent) {
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) {
    isOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener("click", handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener("click", handleClickOutside);
});
</script>

<template>
  <div ref="rootRef" class="relative">
    <button class="relative text-lg" @click="toggleDropdown">
      🔔
      <span
        v-if="notificationStore.unreadCount > 0"
        class="absolute -top-1 -right-1 bg-destructive text-white text-[10px] leading-none rounded-full px-1.5 py-0.5"
      >
        {{ notificationStore.unreadCount }}
      </span>
    </button>

    <div
      v-if="isOpen"
      class="absolute right-0 mt-2 bg-popover border rounded-lg shadow-lg z-50"
    >
      <NotificationList @close="isOpen = false" />
    </div>
  </div>
</template>
