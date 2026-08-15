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

    <!-- fixed (viewport-relative) below sm, absolute+right-0 (bell-relative,
    fixed-width) at sm+: this is a hand-rolled dropdown, not a portalled/
    collision-aware reka Popover (a full rewrite of that mechanism is out
    of scope here). `position:absolute` with left/right resolves against
    the nearest POSITIONED ancestor — here that's this component's own
    small `relative` wrapper (just the bell button, ~28px wide), not the
    viewport, so `left-4 right-4` on an absolute child collapsed the panel
    to a ~2px sliver instead of spanning the screen (confirmed live before
    landing on `fixed`, which anchors to the viewport directly regardless
    of an ancestor's size). A pure width cap
    (NotificationList.vue's old max-w-[calc(100vw-2rem)]) also wasn't
    enough on its own — it bounded the width but not the position, so the
    panel's left edge still ran off-screen since the bell itself isn't at
    the screen's right edge (the avatar sits after it). -->
    <div
      v-if="isOpen"
      class="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 bg-popover border rounded-lg shadow-lg z-50"
    >
      <NotificationList @close="isOpen = false" />
    </div>
  </div>
</template>
