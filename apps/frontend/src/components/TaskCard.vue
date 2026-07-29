<script setup lang="ts">
import { computed, ref } from "vue";
import type { TTaskResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import CommentList from "./CommentList.vue";
import CommentForm from "./CommentForm.vue";
import AttachmentList from "./AttachmentList.vue";
import AttachmentUploadForm from "./AttachmentUploadForm.vue";
import ActivityFeed from "./ActivityFeed.vue";

const props = defineProps<{
  task: TTaskResponse;
}>();

const emit = defineEmits<{
  edit: [task: TTaskResponse];
}>();

const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const STATUS_OPTIONS: TTaskResponse["status"][] = [
  "todo",
  "in-progress",
  "done",
];

// TaskCard had no expand/detail state before comments — this is that pattern.
// CommentList/CommentForm only mount while expanded (v-if below), which is
// what keeps comments from being fetched for every task on initial board load.
const isExpanded = ref(false);
function toggleExpanded() {
  isExpanded.value = !isExpanded.value;
}

// UI-convenience only — hides buttons the backend would reject anyway.
// Real enforcement is assertCanManageTask() in task.service.ts (backend):
// team-admin OR task-assignee OR project-owner, same OR check, not re-derived here.
const canManage = computed(
  () =>
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    props.task.assignees.includes(authStore.user?.id ?? "") ||
    projectStore.currentProject?.owner === authStore.user?.id,
);

function assigneeName(userId: string) {
  const member = teamStore.currentTeam?.members.find((m) => {
    const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
    return memberUserId === userId;
  });
  if (!member) return "Unknown User";
  return typeof member.user === "string" ? "Unknown User" : member.user.name;
}

function handleEdit() {
  emit("edit", props.task);
}

async function handleDelete() {
  if (!confirm("Delete this task? This cannot be undone.")) return;
  try {
    await taskStore.deleteTask(props.task._id);
  } catch {
    // taskStore.error already set
  }
}

async function handleStatusChange(event: Event) {
  const status = (event.target as HTMLSelectElement)
    .value as TTaskResponse["status"];
  try {
    await taskStore.changeStatus(props.task._id, status);
  } catch {
    // taskStore.error already set
  }
}
</script>

<template>
  <div class="border rounded-lg p-3 bg-white space-y-2">
    <div class="flex justify-between items-start gap-2">
      <h4 class="font-medium text-sm">{{ task.title }}</h4>
      <span class="text-xs text-gray-500 border rounded px-1.5 py-0.5 shrink-0">
        P{{ task.priority }}
      </span>
    </div>

    <p v-if="task.description" class="text-xs text-gray-500">
      {{ task.description }}
    </p>

    <p v-if="task.assignees.length" class="text-xs text-gray-600">
      {{ task.assignees.map(assigneeName).join(", ") }}
    </p>

    <div class="flex justify-between items-center pt-1">
      <select
        :value="task.status"
        class="text-xs border rounded px-1.5 py-1"
        @change="handleStatusChange"
      >
        <option v-for="status in STATUS_OPTIONS" :key="status" :value="status">
          {{ status }}
        </option>
      </select>

      <div v-if="canManage" class="flex gap-2">
        <button class="text-blue-600 text-xs" @click="handleEdit">Edit</button>
        <button class="text-red-500 text-xs" @click="handleDelete">
          Delete
        </button>
      </div>
    </div>

    <button class="text-xs text-gray-500 pt-1" @click="toggleExpanded">
      {{ isExpanded ? "▾" : "▸" }} Details
    </button>

    <div v-if="isExpanded" class="space-y-3 pt-1 border-t">
      <div>
        <h5 class="text-xs font-semibold text-gray-600 mb-1">Attachments</h5>
        <AttachmentList :task="task" :can-manage="canManage" />
        <AttachmentUploadForm :task-id="task._id" class="mt-1.5" />
      </div>

      <div>
        <h5 class="text-xs font-semibold text-gray-600 mb-1">Comments</h5>
        <CommentList :task-id="task._id" />
        <CommentForm :task-id="task._id" />
      </div>

      <div>
        <h5 class="text-xs font-semibold text-gray-600 mb-1">Activity</h5>
        <ActivityFeed :task-id="task._id" />
      </div>
    </div>
  </div>
</template>
