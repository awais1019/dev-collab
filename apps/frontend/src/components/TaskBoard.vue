<script setup lang="ts">
import { computed, onMounted } from "vue";
import type { TTaskListItemResponse } from "@dev-collab/shared";
import { useTaskStore } from "../stores/task.store.js";
import TaskCard from "./TaskCard.vue";
import { Skeleton } from "./ui/skeleton";

const props = defineProps<{
  projectId: string;
}>();

const emit = defineEmits<{
  edit: [task: TTaskListItemResponse];
}>();

const taskStore = useTaskStore();

// owns its own fetch now (moved out of ProjectDetailView) — Kanban always
// wants "everything, sorted by creation," never the search/sort/status
// filter TaskListView applies to itself; a generous pageSize stands in for
// true "show me all of them" since the list endpoint is otherwise paginated.
// Refetches on every mount, so switching back from List view (which may
// have left a filtered/sorted taskStore.tasks behind) always shows a fresh,
// complete board.
onMounted(() => {
  taskStore.fetchTasks(props.projectId, {
    pageSize: 100,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
});

const COLUMNS: { status: TTaskListItemResponse["status"]; label: string }[] = [
  { status: "todo", label: "To Do" },
  { status: "in-progress", label: "In Progress" },
  { status: "done", label: "Done" },
];

// read-only client-side grouping of already-fetched tasks — status changes
// go through taskStore.changeStatus (a real PATCH + refetch), so this
// grouping just reflects whatever's currently in taskStore.tasks.
function tasksForStatus(status: TTaskListItemResponse["status"]) {
  return taskStore.tasks.filter((t) => t.status === status);
}

const hasTasks = computed(() => taskStore.tasks.length > 0);

function handleEdit(task: TTaskListItemResponse) {
  emit("edit", task);
}
</script>

<template>
  <div>
    <!-- lg (1024px), not sm (640px): 3 columns that early crushed real task
    titles down to a handful of characters at 768px (confirmed via a live
    screenshot with real card content, not the sparse 1-task-per-column
    data an earlier check happened to use) — single-column below lg gives
    each card its full width instead. -->
    <div v-if="taskStore.loading" class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div
        v-for="col in 3"
        :key="col"
        class="bg-muted/50 rounded-lg p-3 space-y-2"
      >
        <Skeleton class="h-4 w-20 mb-3" />
        <Skeleton class="h-16 w-full rounded" />
        <Skeleton class="h-16 w-full rounded" />
      </div>
    </div>
    <p v-else-if="!hasTasks" class="text-muted-foreground">
      No tasks yet. Create one to get started.
    </p>

    <div v-else class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div
        v-for="column in COLUMNS"
        :key="column.status"
        class="bg-muted/50 rounded-lg p-3"
      >
        <h3 class="text-sm font-medium text-muted-foreground mb-3">
          {{ column.label }}
          <span class="text-xs text-muted-foreground/70"
            >({{ tasksForStatus(column.status).length }})</span
          >
        </h3>
        <div class="space-y-2">
          <TaskCard
            v-for="task in tasksForStatus(column.status)"
            :key="task._id"
            :task="task"
            @edit="handleEdit"
          />
        </div>
      </div>
    </div>
  </div>
</template>
