<script setup lang="ts">
import { computed, onMounted } from "vue";
import type { TActivityLogResponse } from "@dev-collab/shared";
import { useActivityStore } from "../stores/activity.store.js";
import { Button } from "./ui/button";
import FeedSkeleton from "./skeletons/FeedSkeleton.vue";

const props = defineProps<{
  taskId: string;
}>();

const activityStore = useActivityStore();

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

// derives a human-readable message from action + metadata. Comments and
// Activity now share one Task Detail page, so comment_added/comment_deleted
// are included here too (previously excluded to avoid duplicating a
// separate Comments panel — that reasoning no longer applies). A default
// fallback keeps this forward-compatible with any future action string.
function formatActivity(entry: TActivityLogResponse): string {
  switch (entry.action) {
    case "task.created":
      return "created this task";
    case "task.status_changed":
      return `changed status from ${statusLabel(
        entry.metadata.from,
      )} to ${statusLabel(entry.metadata.to)}`;
    case "task.assignees_changed":
      // metadata only carries assignee ids, no names (same reasoning as
      // NotificationItem.vue) — kept name-free rather than guessing
      return "updated the assignees";
    case "task.priority_changed":
      return `changed priority from P${entry.metadata.from} to P${entry.metadata.to}`;
    case "task.attachment_uploaded":
      return `uploaded ${entry.metadata.filename ?? "an attachment"}`;
    case "task.attachment_removed":
      return `removed ${entry.metadata.filename ?? "an attachment"}`;
    case "comment_added":
      return "added a comment";
    case "comment_deleted":
      return "deleted a comment";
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
  <div>
    <FeedSkeleton v-if="loading && activities.length === 0" :count="3" />
    <p
      v-else-if="activities.length === 0"
      class="text-sm text-muted-foreground"
    >
      No activity yet.
    </p>

    <!-- chronological timeline: a connector line down the left with a dot
    per entry, newest-first (the feed's own sort order). -->
    <ol v-else class="space-y-0">
      <li
        v-for="(entry, index) in activities"
        :key="entry._id"
        class="relative pb-5 pl-6 last:pb-0"
      >
        <span
          v-if="index < activities.length - 1"
          class="absolute left-[5px] top-3 bottom-0 w-px bg-border"
        />
        <span
          class="absolute left-0 top-1.5 size-2.5 rounded-full bg-primary ring-4 ring-background"
        />
        <div class="flex items-start justify-between gap-2">
          <p class="min-w-0 text-sm">
            <span class="font-medium">{{ entry.actorName }}</span>
            {{ " "
            }}<span class="text-muted-foreground">{{
              formatActivity(entry)
            }}</span>
          </p>
          <span class="font-mono text-xs text-muted-foreground shrink-0">{{
            relativeTime(entry.createdAt)
          }}</span>
        </div>
      </li>
    </ol>

    <Button
      v-if="hasMore"
      variant="link"
      size="sm"
      class="h-auto p-0 mt-2"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load more activity" }}
    </Button>
  </div>
</template>
