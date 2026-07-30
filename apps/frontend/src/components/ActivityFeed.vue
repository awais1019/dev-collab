<script setup lang="ts">
import { computed, onMounted } from "vue";
import type { TActivityLogResponse } from "@dev-collab/shared";
import { useActivityStore } from "../stores/activity.store.js";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Skeleton } from "./ui/skeleton";

const props = defineProps<{
  taskId: string;
}>();

const activityStore = useActivityStore();

// same "fetch only on expand" pattern as CommentList — this component only
// exists in the DOM while its parent TaskCard is expanded (v-if, not v-show).
onMounted(() => {
  activityStore.fetchActivity(props.taskId);
});

const activities = computed(
  () => activityStore.activitiesByTask[props.taskId] ?? [],
);
const loading = computed(
  () => activityStore.loadingByTask[props.taskId] ?? false,
);
const hasMore = computed(() => !!activityStore.nextCursorByTask[props.taskId]);

function loadMore() {
  activityStore.loadMoreActivity(props.taskId);
}

// task.status is a hyphenated slug ('todo' / 'in-progress' / 'done') —
// this only prettifies it for display, doesn't touch the underlying value.
const STATUS_LABELS: Record<string, string> = {
  todo: "Todo",
  "in-progress": "In Progress",
  done: "Done",
};
function statusLabel(status: unknown): string {
  return STATUS_LABELS[status as string] ?? String(status);
}

// derives a human-readable message from action + metadata. This feed only
// ever returns 'task.status_changed' and 'task.assignees_changed' (see
// activity.service.ts on the backend — comment_added is deliberately
// excluded), but a default fallback keeps this forward-compatible with any
// future action string rather than rendering nothing.
function formatActivity(entry: TActivityLogResponse): string {
  switch (entry.action) {
    case "task.status_changed":
      return `changed status from ${statusLabel(
        entry.metadata.from,
      )} to ${statusLabel(entry.metadata.to)}`;
    case "task.assignees_changed":
      // metadata only carries assignee ids, no names (same reasoning as
      // NotificationItem.vue) — kept name-free rather than guessing
      return "updated the assignees";
    default:
      return `performed ${entry.action}`;
  }
}

// same vanilla Intl.RelativeTimeFormat helper as CommentList.vue /
// NotificationItem.vue — duplicated inline per repo convention, no shared util.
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
</script>

<template>
  <div class="space-y-2">
    <div v-if="loading && activities.length === 0" class="space-y-2">
      <div v-for="i in 2" :key="i" class="flex items-center gap-1.5">
        <Skeleton class="size-4 rounded-full shrink-0" />
        <Skeleton class="h-3 w-full max-w-[16rem]" />
      </div>
    </div>
    <p v-else-if="activities.length === 0" class="text-xs text-gray-500">
      No activity yet.
    </p>

    <ul v-else class="space-y-2">
      <li
        v-for="entry in activities"
        :key="entry._id"
        class="border rounded px-2 py-1.5"
      >
        <div class="flex justify-between items-start gap-2">
          <div class="flex items-start gap-1.5">
            <Avatar class="size-4 mt-0.5">
              <AvatarFallback class="text-[8px]">
                {{ entry.actorName[0] }}
              </AvatarFallback>
            </Avatar>
            <span class="text-xs text-gray-700">
              <span class="font-medium">{{ entry.actorName }}</span>
              {{ " " }}{{ formatActivity(entry) }}
            </span>
          </div>
          <span class="text-xs text-gray-400 font-mono shrink-0">{{
            relativeTime(entry.createdAt)
          }}</span>
        </div>
      </li>
    </ul>

    <button
      v-if="hasMore"
      class="text-xs text-primary"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load more activity" }}
    </button>
  </div>
</template>
