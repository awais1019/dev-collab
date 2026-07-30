<script setup lang="ts">
import { ref, computed } from "vue";
import type { TTaskResponse } from "@dev-collab/shared";
import { useTaskStore } from "../stores/task.store.js";
import TaskCard from "./TaskCard.vue";
import TaskFormModal from "./TaskFormModal.vue";
import { Skeleton } from "./ui/skeleton";
import { Button } from "./ui/button";

const props = defineProps<{
  projectId: string;
}>();

const taskStore = useTaskStore();

const showFormModal = ref(false);
const editingTask = ref<TTaskResponse | null>(null);

const COLUMNS: { status: TTaskResponse["status"]; label: string }[] = [
  { status: "todo", label: "To Do" },
  { status: "in-progress", label: "In Progress" },
  { status: "done", label: "Done" },
];

// read-only client-side grouping of already-fetched tasks — NOT the same as
// Projects' archived-toggle, which always refetches from the server. Status
// changes go through taskStore.changeStatus (a real PATCH), so this grouping
// just reflects whatever's already in taskStore.tasks.
function tasksForStatus(status: TTaskResponse["status"]) {
  return taskStore.tasks.filter((t) => t.status === status);
}

const hasTasks = computed(() => taskStore.tasks.length > 0);

function openCreateModal() {
  editingTask.value = null;
  showFormModal.value = true;
}

function openEditModal(task: TTaskResponse) {
  editingTask.value = task;
  showFormModal.value = true;
}

function closeModal() {
  showFormModal.value = false;
  editingTask.value = null;
}
</script>

<template>
  <div>
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-lg font-semibold">Tasks</h2>
      <Button size="sm" @click="openCreateModal">+ New Task</Button>
    </div>

    <div v-if="taskStore.loading" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div
        v-for="col in 3"
        :key="col"
        class="bg-gray-50 rounded-lg p-3 space-y-2"
      >
        <Skeleton class="h-4 w-20 mb-3" />
        <Skeleton class="h-16 w-full rounded" />
        <Skeleton class="h-16 w-full rounded" />
      </div>
    </div>
    <p v-else-if="!hasTasks" class="text-gray-500">
      No tasks yet. Create one to get started.
    </p>

    <div v-else class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div
        v-for="column in COLUMNS"
        :key="column.status"
        class="bg-gray-50 rounded-lg p-3"
      >
        <h3 class="text-sm font-medium text-gray-600 mb-3">
          {{ column.label }}
          <span class="text-xs text-gray-400"
            >({{ tasksForStatus(column.status).length }})</span
          >
        </h3>
        <div class="space-y-2">
          <TaskCard
            v-for="task in tasksForStatus(column.status)"
            :key="task._id"
            :task="task"
            @edit="openEditModal"
          />
        </div>
      </div>
    </div>

    <TaskFormModal
      v-if="showFormModal"
      :project-id="projectId"
      :task="editingTask"
      @close="closeModal"
      @saved="closeModal"
    />
  </div>
</template>
