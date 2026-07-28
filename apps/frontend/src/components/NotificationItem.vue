<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import type { TNotificationResponse } from "@dev-collab/shared";
import { useNotificationStore } from "../stores/notification.store.js";
import { useTaskStore } from "../stores/task.store.js";

const props = defineProps<{
  notification: TNotificationResponse;
}>();

const emit = defineEmits<{
  close: [];
}>();

const router = useRouter();
const notificationStore = useNotificationStore();
const taskStore = useTaskStore();

// generic on purpose — payload only has ids (no populate, matching every
// other response type's convention), and a user's notifications can span
// teams the current teamStore.currentTeam isn't even loaded for, so
// assignee/author NAMES aren't reliably resolvable client-side here.
const message = computed(() => {
  switch (props.notification.type) {
    case "task_assigned":
      return "You were assigned to a task";
    case "new_comment":
      return "New comment on a task you're assigned to";
    default:
      return `Notification: ${props.notification.type}`;
  }
});

// small vanilla relative-time formatter — duplicated inline, same as
// CommentList.vue's own copy (no shared util introduced)
function relativeTime(iso: string): string {
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const divisions: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "seconds"],
    [60, "minutes"],
    [24, "hours"],
    [7, "days"],
    [4.34524, "weeks"],
    [12, "months"],
    [Number.POSITIVE_INFINITY, "years"],
  ];
  let duration = diffSec;
  for (const [amount, unit] of divisions) {
    if (Math.abs(duration) < amount)
      return rtf.format(-Math.round(duration), unit);
    duration /= amount;
  }
  return rtf.format(-Math.round(duration), "years");
}

async function handleClick() {
  if (!props.notification.read) {
    try {
      await notificationStore.markAsRead(props.notification._id);
    } catch {
      // notificationStore.error already set
    }
  }

  const taskId = props.notification.payload.taskId;
  if (typeof taskId === "string") {
    await taskStore.fetchTaskById(taskId);
    if (taskStore.currentTask) {
      router.push(`/projects/${taskStore.currentTask.project}`);
    }
  }

  emit("close");
}
</script>

<template>
  <li
    class="px-3 py-2 cursor-pointer hover:bg-gray-50 border-b last:border-b-0"
    :class="!notification.read && 'bg-blue-50 font-semibold'"
    @click="handleClick"
  >
    <div class="flex justify-between items-start gap-2">
      <p class="text-sm">{{ message }}</p>
      <span class="text-xs text-gray-400 shrink-0 font-normal">
        {{ relativeTime(notification.createdAt) }}
      </span>
    </div>
  </li>
</template>
